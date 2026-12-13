# Prepares the hosted (Claude artifact) build. Run: python tools/make_artifact.py
# The host does not serve .glb and blocks vendored-file review, so: models ship as base64 JSON, three.js loads from jsDelivr.
import base64, json, os, glob
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for f in glob.glob(os.path.join(root, "assets", "models", "*.glb")):
    json.dump({"b64": base64.b64encode(open(f, "rb").read()).decode()}, open(f + ".json", "w"))
s = open(os.path.join(root, "index.html"), encoding="utf-8").read()
a = '<script type="importmap">{ "imports": { "three": "./vendor/three.module.min.js", "three/addons/": "./vendor/addons/" } }</script>'
b = ('<script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.min.js", '
     '"three/addons/": "https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/" } }</script>\n<script>window.BR_MODELS_B64 = true;</script>')
assert s.count(a) == 1
os.makedirs(os.path.join(root, "tools", "artifact"), exist_ok=True)
open(os.path.join(root, "tools", "artifact", "index.html"), "w", encoding="utf-8", newline="").write(s.replace(a, b))
print("ok")
