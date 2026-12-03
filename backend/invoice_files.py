"""Preserve original document bytes and prepare the companion PDF."""
import io
import re
from PIL import Image, ImageOps

_IMAGE_FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
_MAX_PIXELS = 24_000_000


def export_stem(filename):
    # Both files share the same stem, without paths or header delimiters.
    stem = re.sub(r"\.[^.]+$", "", filename or "")
    return re.sub(r"[^A-Za-z0-9._-]", "_", stem).strip(".")[:140] or "racun"


def companion_pdf(data, mime):
    """Use the original PDF; wrap supported photos without rewriting their content."""
    if mime == "application/pdf":
        if not data or not data.startswith(b"%PDF"):
            raise ValueError("Original ni veljaven PDF.")
        return data
    fmt = _IMAGE_FORMATS.get(mime)
    if not fmt:
        raise ValueError("Ta oblika dokumenta ni podprta za PDF.")
    try:
        with Image.open(io.BytesIO(data), formats=[fmt]) as source:
            if source.width * source.height > _MAX_PIXELS:
                raise ValueError("Slika je prevelika za pretvorbo v PDF.")
            if getattr(source, "n_frames", 1) != 1:
                raise ValueError("Slika z več sličicami ni podprta.")
            with ImageOps.exif_transpose(source) as image:
                with image.convert("RGBA") as rgba, Image.new("RGB", rgba.size, "white") as page:
                    page.paste(rgba, mask=rgba.getchannel("A"))
                    result = io.BytesIO()
                    page.save(result, "PDF", resolution=150.0)
                    return result.getvalue()
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Izvirne slike ni mogoče pretvoriti v PDF.") from exc
