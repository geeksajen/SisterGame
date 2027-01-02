# 修掉大頭照嘴巴裡算圖留下的細裂線：只把嘴巴裡暗的那一塊抹平，牙齒和舌頭不動。只能用在 2048×2048 的圖。
# 用法：python fix.py 算好的圖.png 修好的圖.png        （要先 pip install numpy pillow scikit-image）
import sys
import numpy as np
from PIL import Image
from skimage.filters import gaussian
from skimage.measure import label
from skimage.morphology import dilation, disk, erosion

a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float) / 255
c = a[1190:1540, 930:1450]
# 最大的那塊暗的就是嘴巴裡面
parts = label(c[..., 0] < .42)
mouth = parts == 1 + np.argmax(np.bincount(parts.ravel())[1:])
g = c.mean(2)
crack = mouth & (np.abs(g - gaussian(g * mouth, 20) / np.maximum(gaussian(mouth * 1., 20), 1e-3)) > .022)
keep = (erosion(mouth, disk(3)) & ~dilation(crack, disk(4))) * 1.
low = gaussian(c * keep[..., None], 9, channel_axis=-1) / np.maximum(gaussian(keep, 9), 1e-6)[..., None]
w = np.clip(gaussian(erosion(mouth, disk(4)) * 1., 1.5), 0, 1)[..., None]
a[1190:1540, 930:1450] = c * (1 - w) + low * w
Image.fromarray((a.clip(0, 1) * 255).round().astype('uint8')).save(sys.argv[2])
