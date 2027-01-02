# 從大頭照裁出網頁的小圖示，寫進 public/。要先 pip install pillow，在哪個資料夾執行都可以。
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
PUBLIC = HERE.parent.parent / 'public'
# 只留臉和雪鏡，縮到 16 像素才認得出來
FACE = (370, 330, 1670, 1630)
face = Image.open(HERE / '快遞大頭照.png').convert('RGB').crop(FACE)


def rounded(n):
    icon = face.resize((n, n), Image.LANCZOS)
    if n <= 48:
        icon = icon.filter(ImageFilter.UnsharpMask(.6, 90, 0))
    mask = Image.new('L', (n * 8, n * 8), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, n * 8 - 1, n * 8 - 1), n * 8 * .22, fill=255)
    icon.putalpha(mask.resize((n, n), Image.LANCZOS))
    return icon


rounded(32).save(PUBLIC / 'favicon-32.png', optimize=True)
rounded(192).save(PUBLIC / 'favicon.png', optimize=True)
# iPhone 會自己切圓角，所以這張是方的
face.resize((180, 180), Image.LANCZOS).save(PUBLIC / 'apple-touch-icon.png', optimize=True)
