"""Check manager photo coverage and the attribution metadata used by the site."""
import json
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public' / 'data'
MANIFEST = DATA / 'manager-photos.json'
names = set()
def scan(value):
    if isinstance(value, dict):
        for key, item in value.items():
            if key == 'manager' and isinstance(item, str) and item.strip():
                names.add(item)
            if key == 'managers' and isinstance(item, list):
                names.update(m['name'] for m in item if isinstance(m, dict) and isinstance(m.get('name'), str) and m['name'].strip())
            scan(item)
    elif isinstance(value, list):
        for item in value:
            scan(item)

for path in DATA.rglob('*.json'):
    if path != MANIFEST:
        with path.open(encoding='utf-8') as f:
            scan(json.load(f))
with MANIFEST.open(encoding='utf-8') as f:
    manifest = json.load(f)
errors = []
covered = set()
paths = set()
photo_by_name = {}
for photo in manifest['photos']:
    for field in ('path', 'source', 'author', 'license', 'licenseUrl', 'changes'):
        if not isinstance(photo.get(field), str) or not photo[field].strip():
            errors.append(f'Missing {field}: {photo}')
    for field in ('source', 'licenseUrl'):
        if urlparse(photo.get(field, '')).scheme != 'https':
            errors.append(f'Invalid {field}: {photo}')
    for name in photo.get('names', []):
        if name in covered:
            errors.append(f'Duplicate name: {name}')
        covered.add(name)
        photo_by_name[name] = photo.get('path')
    if not photo.get('names'):
        errors.append(f'No names: {photo}')
    rel = photo.get('path', '')
    image = (ROOT / 'public' / rel.lstrip('/')).resolve()
    if not rel.startswith('/images/managers/') or not image.is_relative_to((ROOT / 'public' / 'images' / 'managers').resolve()):
        errors.append(f'Invalid image path: {rel}')
    elif rel in paths:
        errors.append(f'Duplicate image path: {rel}')
    else:
        paths.add(rel)
        try:
            with Image.open(image) as im:
                image_format = im.format
                if image_format not in {'WEBP', 'PNG'}:
                    errors.append(f'Unsupported image format: {rel}')
                im.verify()
            if image_format == 'PNG':
                with Image.open(image) as im:
                    alpha_extrema = im.getchannel('A').getextrema() if im.mode in {'RGBA', 'LA'} else None
                    if alpha_extrema != (0, 255):
                        errors.append(f'PNG must have transparent and fully opaque pixels: {rel}')
        except Exception as exc:
            errors.append(f'Unreadable image {rel}: {exc}')
for entry in manifest['missing']:
    name = entry.get('name')
    if not name or not entry.get('reason'):
        errors.append(f'Incomplete missing entry: {entry}')
    if name in covered:
        errors.append(f'Duplicate name: {name}')
    covered.add(name)
for name in sorted(names - covered):
    errors.append(f'Unaccounted manager: {name}')
for name in sorted(covered - names):
    errors.append(f'Name no longer in data: {name}')
inventory = json.loads((ROOT / 'data' / 'manager-photo-inventory.json').read_text(encoding='utf-8'))
inventory_names = [name for group in inventory for name in group['names']]
if len(inventory_names) != len(set(inventory_names)) or set(inventory_names) != names:
    errors.append('Inventory names are duplicated or do not match data')
for group in inventory:
    photo_paths = {photo_by_name[name] for name in group['names'] if name in photo_by_name}
    if len(photo_paths) > 1:
        errors.append(f"Multiple photos for one identity: {group['names']}")
    if photo_paths and any(name not in photo_by_name for name in group['names']):
        errors.append(f"Photo missing an inventoried alias: {group['names']}")
formats = {}
for photo in manifest['photos']:
    image = (ROOT / 'public' / photo['path'].lstrip('/'))
    suffix = image.suffix.lower()
    formats[suffix] = formats.get(suffix, 0) + 1
print(f'{len(names)} name strings, {len(inventory)} provisional identity groups, {len(manifest["photos"])} photos, {len(manifest["missing"])} missing entries; {formats} formats; {len(errors)} errors')
for error in errors:
    print(error)
raise SystemExit(bool(errors))
