import base64
from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps


def validate_photo(encoded):
    try:
        raw = base64.b64decode(encoded, validate=True)
        source = BytesIO(raw)
        with Image.open(source, formats=["JPEG", "PNG"]) as image:
            if image.width * image.height > 16000000 or getattr(image, "is_animated", False):
                raise ValueError()
            image.load()
        return raw
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(400, "Choose a valid JPEG or PNG up to 3 MB and 16 megapixels.")


def compress_photo(raw):
    with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as image:
        image.thumbnail((1280, 1280))
        pixels = ImageOps.exif_transpose(image).convert("RGB")
        pixels.info.clear()
        output = BytesIO()
        pixels.save(output, format="JPEG", quality=82)
        return output.getvalue()
