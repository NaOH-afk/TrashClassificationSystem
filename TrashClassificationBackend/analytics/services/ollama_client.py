"""Ollama API 客户端（兼容 /api/chat 与 /api/generate）。"""

import json
import logging
import re

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class OllamaError(Exception):
    pass


def _strip_think_tags(text: str) -> str:
    """移除 deepseek-r1 等模型的思考段。"""
    return re.sub(
        r"<\s*think\s*>[\s\S]*?<\s*/\s*think\s*>",
        "",
        text,
        flags=re.IGNORECASE,
    ).strip()


def _extract_json(text: str):
    cleaned = _strip_think_tags(text)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned)
    if fenced:
        try:
            return json.loads(fenced.group(1).strip())
        except json.JSONDecodeError:
            pass

    brace = re.search(r"\{[\s\S]*\}", cleaned)
    if brace:
        try:
            return json.loads(brace.group())
        except json.JSONDecodeError:
            pass

    return {"summary_text": cleaned, "parse_error": True}


def _ollama_error_message(exc: requests.RequestException) -> str:
    if isinstance(exc, requests.HTTPError) and exc.response is not None:
        try:
            body = exc.response.json()
            if isinstance(body, dict) and body.get("error"):
                return str(body["error"])
        except (ValueError, json.JSONDecodeError):
            pass
        return f"{exc.response.status_code} {exc.response.reason}"
    return str(exc)


class OllamaClient:
    def __init__(
        self,
        base_url=None,
        model=None,
        timeout=None,
        embed_model=None,
    ):
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.model = model or settings.OLLAMA_MODEL
        self.timeout = timeout or settings.OLLAMA_TIMEOUT_SECONDS
        self.embed_model = embed_model or settings.OLLAMA_EMBED_MODEL
        self.temperature = getattr(settings, "OLLAMA_TEMPERATURE", 0.2)

    def _list_model_names(self):
        response = requests.get(f"{self.base_url}/api/tags", timeout=10)
        response.raise_for_status()
        return [m.get("name", "") for m in response.json().get("models", [])]

    def resolve_model_name(self):
        """将 .env 中的短名解析为 ollama list 中的完整名（如 deepseek-r1 -> deepseek-r1:7b）。"""
        try:
            names = self._list_model_names()
        except requests.RequestException:
            return self.model

        if not names:
            return self.model

        if self.model in names:
            return self.model

        prefix = self.model.split(":")[0]
        for name in names:
            if name == prefix or name.startswith(f"{prefix}:"):
                return name
            if prefix in name:
                return name

        return self.model

    def health_check(self):
        try:
            names = self._list_model_names()
            resolved = self.resolve_model_name()
            model_available = resolved in names
            return {
                "reachable": True,
                "models": names,
                "configured_model": self.model,
                "resolved_model": resolved,
                "model_available": model_available,
                "hint": (
                    None
                    if model_available
                    else (
                        f'本地未找到模型 "{self.model}"，请执行: ollama pull {self.model}'
                    )
                ),
            }
        except requests.RequestException as exc:
            logger.warning("Ollama 不可达: %s", exc)
            return {
                "reachable": False,
                "error": str(exc),
                "configured_model": self.model,
            }

    def _post_chat(self, model: str, system_prompt: str, user_prompt: str):
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
            "format": "json",
            "options": {"temperature": self.temperature},
        }
        response = requests.post(
            f"{self.base_url}/api/chat",
            json=payload,
            timeout=self.timeout,
        )
        response.raise_for_status()
        return response.json().get("message", {}).get("content", "")

    def _post_generate(self, model: str, system_prompt: str, user_prompt: str):
        """旧版或部分环境仅支持 /api/generate。"""
        prompt = (
            f"{system_prompt}\n\n"
            f"---\n用户数据：\n{user_prompt}\n\n"
            "请严格只输出 JSON，不要 Markdown 或其它说明。"
        )
        payload = {
            "model": model,
            "prompt": prompt,
            "stream": False,
            "format": "json",
            "options": {"temperature": self.temperature},
        }
        response = requests.post(
            f"{self.base_url}/api/generate",
            json=payload,
            timeout=self.timeout,
        )
        response.raise_for_status()
        return response.json().get("response", "")

    def chat_json(self, system_prompt: str, user_prompt: str):
        model = self.resolve_model_name()
        content = ""
        api_used = "chat"
        last_error = None

        try:
            content = self._post_chat(model, system_prompt, user_prompt)
        except requests.RequestException as exc:
            last_error = exc
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in (404, 405):
                logger.info(
                    "Ollama /api/chat 不可用 (%s)，尝试 /api/generate", status
                )
                try:
                    content = self._post_generate(model, system_prompt, user_prompt)
                    api_used = "generate"
                    last_error = None
                except requests.RequestException as gen_exc:
                    last_error = gen_exc
            else:
                raise OllamaError(
                    f"Ollama 请求失败: {_ollama_error_message(exc)}"
                ) from exc

        if last_error is not None:
            msg = _ollama_error_message(last_error)
            hint = ""
            if "not found" in msg.lower() or "404" in msg:
                hint = (
                    f' 请确认已安装模型: ollama pull {self.model}，'
                    f"且 ollama list 中存在该模型。"
                )
            raise OllamaError(f"Ollama 请求失败: {msg}.{hint}") from last_error

        if not content:
            raise OllamaError("Ollama 返回空内容")

        parsed = _extract_json(content)
        return {
            "analysis": parsed,
            "raw_content": content,
            "model": model,
            "api_used": api_used,
        }

    def embed(self, text: str):
        payload = {"model": self.embed_model, "input": text}
        try:
            response = requests.post(
                f"{self.base_url}/api/embed",
                json=payload,
                timeout=30,
            )
            response.raise_for_status()
            return response.json()
        except requests.RequestException as exc:
            raise OllamaError(f"Ollama embed 失败: {_ollama_error_message(exc)}") from exc
