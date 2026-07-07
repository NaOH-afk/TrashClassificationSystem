"""配置文件"""
from pathlib import Path

BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "dataset" / "processed"
MODEL_DIR = BASE_DIR / "models"
LOG_DIR = BASE_DIR / "logs"

BATCH_SIZE = 32
NUM_EPOCHS = 60
LEARNING_RATE = 0.0003
IMAGE_SIZE = 224
NUM_WORKERS = 0

MODEL_NAME = "mobilenet_v2"

DO_COMPARISON = False
COMPARISON_MODELS = ["mobilenet_v2", "resnet18", "efficientnet_b0"]

EARLY_STOP_PATIENCE = 15

# 正则化（适中）
WEIGHT_DECAY = 1e-4
DROPOUT_RATE = 0.3         # 降到 0.3
LABEL_SMOOTHING = 0.05      # 降到 0.05

# 训练策略
FREEZE_BACKBONE_EPOCHS = 3  # 缩短预热
WARMUP_EPOCHS = 2

NUM_CLASSES = None
