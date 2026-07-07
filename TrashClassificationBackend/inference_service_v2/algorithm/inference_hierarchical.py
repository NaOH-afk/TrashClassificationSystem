"""
分层模型推理接口 —— 供后端 Flask/FastAPI 调用。

用法:
    from inference_hierarchical import load_models, predict

    load_models()                           # 服务启动时调用一次
    result = predict("图片路径.jpg")          # 每次识别调用

返回格式:
    {
        "big_class": "可回收垃圾",
        "big_confidence": 0.95,
        "sub_class": "塑料瓶",
        "sub_confidence": 0.88,
        "top3": [
            {"big_class": "...", "sub_class": "...", "confidence": 0.88},
            ...
        ]
    }
"""
import json
from pathlib import Path

import warnings
warnings.filterwarnings("ignore", message=".*weights_only.*")

import torch
import torch.nn.functional as F
from torchvision import transforms, models
from PIL import Image

MODEL_DIR = Path(__file__).parent / "models"

# 全局缓存
_models = {}       # {"level1": model, "level2_可回收垃圾": model, ...}
_class_names = {}  # {"level1": [...], "level2_可回收垃圾": [...], ...}
_device = None
_loaded = False

# 大类 → 模型名映射
BIG_TO_MODEL = {
    "可回收垃圾": "level2_可回收垃圾",
    "厨余垃圾":   "level2_厨余垃圾",
    "有害垃圾":   "level2_有害垃圾",
    "其他垃圾":   "level2_其他垃圾",
}


def _get_transform():
    return transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])


def _build_model(num_classes):
    model = models.mobilenet_v2(weights=None)
    model.classifier = torch.nn.Sequential(
        torch.nn.Dropout(0.3),
        torch.nn.Linear(model.last_channel, num_classes),
    )
    return model


def load_models():
    """加载所有模型（启动时调用一次）"""
    global _models, _class_names, _device, _loaded
    if _loaded:
        return

    _device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    # 加载第一层
    ckpt1 = torch.load(MODEL_DIR / "level1_4class.pth", map_location=_device, weights_only=False)
    _class_names["level1"] = ckpt1["class_names"]
    model1 = _build_model(len(_class_names["level1"]))
    model1.load_state_dict(ckpt1["model_state_dict"])
    model1.to(_device).eval()
    _models["level1"] = model1
    print(f"  [OK] level1: {len(_class_names['level1'])} 类")

    # 加载第二层（4个）
    for big_class, model_key in BIG_TO_MODEL.items():
        pth_path = MODEL_DIR / f"{model_key}.pth"
        if not pth_path.exists():
            print(f"  [跳过] {model_key}.pth 不存在")
            continue
        ckpt = torch.load(pth_path, map_location=_device, weights_only=False)
        _class_names[model_key] = ckpt["class_names"]
        model = _build_model(len(_class_names[model_key]))
        model.load_state_dict(ckpt["model_state_dict"])
        model.to(_device).eval()
        _models[model_key] = model
        print(f"  [OK] {model_key}: {len(_class_names[model_key])} 类")

    _loaded = True
    print(f"  设备: {_device} | 模型全部加载完成")


def predict(image_path):
    """
    预测单张图片的垃圾类别。

    返回:
        {
            "big_class": str,           # 大类名称
            "big_confidence": float,    # 大类置信度
            "sub_class": str,           # 细分类别名称
            "sub_confidence": float,    # 细分类别置信度
            "top3": [                   # Top-3 综合预测
                {"big_class": str, "sub_class": str, "confidence": float},
                ...
            ]
        }
    """
    if not _loaded:
        load_models()

    transform = _get_transform()
    image = Image.open(image_path).convert("RGB")
    tensor = transform(image).unsqueeze(0).to(_device)

    # --- 第一层：大类预测 ---
    with torch.no_grad():
        l1_out = _models["level1"](tensor)
        l1_probs = F.softmax(l1_out, dim=1)

    l1_top3_prob, l1_top3_idx = torch.topk(l1_probs, k=3, dim=1)

    top_big_idx = l1_top3_idx[0, 0].item()
    top_big_name = _class_names["level1"][top_big_idx]
    top_big_conf = round(l1_top3_prob[0, 0].item(), 4)

    # --- 第二层：细分类别预测 ---
    model_key = BIG_TO_MODEL.get(top_big_name)
    sub_class = top_big_name
    sub_conf = top_big_conf
    top3_results = []

    if model_key and model_key in _models:
        with torch.no_grad():
            l2_out = _models[model_key](tensor)
            l2_probs = F.softmax(l2_out, dim=1)

        l2_top3_prob, l2_top3_idx = torch.topk(l2_probs, k=min(3, len(_class_names[model_key])), dim=1)

        top_sub_idx = l2_top3_idx[0, 0].item()
        top_sub_name = _class_names[model_key][top_sub_idx]
        top_sub_prob = round(l2_top3_prob[0, 0].item(), 4)

        sub_class = top_sub_name
        sub_conf = top_sub_prob

        # 综合 Top-3
        for i in range(3):
            if i < l1_top3_prob.size(1):
                big_idx = l1_top3_idx[0, i].item()
                big_name = _class_names["level1"][big_idx]
                big_prob = l1_top3_prob[0, i].item()

                mk = BIG_TO_MODEL.get(big_name)
                if mk and mk in _models:
                    with torch.no_grad():
                        sub_out = _models[mk](tensor)
                        sub_probs = F.softmax(sub_out, dim=1)
                    best_sub_idx = sub_probs.argmax(dim=1).item()
                    best_sub_name = _class_names[mk][best_sub_idx]
                    best_sub_prob = sub_probs[0, best_sub_idx].item()
                    combined_conf = round(big_prob * best_sub_prob, 4)
                    top3_results.append({
                        "big_class": big_name,
                        "sub_class": best_sub_name,
                        "confidence": combined_conf,
                    })
    else:
        # 如果该大类没有二级模型，直接用大类作为 sub_class
        top3_results = [
            {"big_class": top_big_name, "sub_class": top_big_name, "confidence": round(l1_top3_prob[0, i].item(), 4)}
            for i in range(min(3, l1_top3_prob.size(1)))
        ]

    return {
        "big_class": top_big_name,
        "big_confidence": top_big_conf,
        "sub_class": sub_class,
        "sub_confidence": sub_conf,
        "top3": top3_results,
    }


def predict_batch(image_paths):
    """批量预测"""
    return [predict(p) for p in image_paths]


def get_model_info():
    """返回模型元信息"""
    if not _loaded:
        load_models()
    info = {"level1": {"classes": _class_names["level1"]}}
    for key in BIG_TO_MODEL.values():
        if key in _class_names:
            info[key] = {"classes": _class_names[key]}
    return info


# ============ 测试 ============

if __name__ == "__main__":
    import sys
    load_models()

    if len(sys.argv) > 1:
        result = predict(sys.argv[1])
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print("用法: python inference_hierarchical.py <图片路径>")
