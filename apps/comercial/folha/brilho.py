# brilho leve nas luzes (metade do tamanho) e JPEG
from PIL import Image, ImageFilter, ImageChops
import glob,os
for f in glob.glob('/tmp/ff/*.png'):
    im=Image.open(f).convert('RGB');n=os.path.basename(f)[:-4]
    s=im.resize((im.width//4,im.height//4));hi=s.point(lambda v:max(0,v-170)*3)
    if n=='painel': hi=s.point(lambda v:max(0,v-120)*2)
    g=hi.filter(ImageFilter.GaussianBlur(4)).point(lambda v:v*.45);g2=hi.filter(ImageFilter.GaussianBlur(22 if n=='painel' else 14)).point(lambda v:v*(.9 if n=='painel' else .5))
    im=ImageChops.screen(im,ImageChops.add(g,g2).resize(im.size,Image.BICUBIC));im.save(f'/tmp/fj/{n}.jpg',quality=93)
