# Pose 3D for Forge Neo - the download of the Anima 3D pose ControlNet, without Forge and without the network.
# Run: python tests/model_test.py

import hashlib
import importlib.util
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path


def load_script():
    """scripts/pose3d.py with stand-ins for the Forge modules it imports."""
    opts = types.SimpleNamespace(data={})
    shared = types.SimpleNamespace(opts=opts, cmd_opts=types.SimpleNamespace(), models_path="models")
    calls = []
    callbacks = types.SimpleNamespace(on_ui_settings=lambda f: None, on_before_ui=lambda f: None)
    modules = types.ModuleType("modules")
    modules.script_callbacks, modules.scripts, modules.shared = callbacks, types.SimpleNamespace(Script=object), shared
    sys.modules["modules"] = modules
    sys.modules.setdefault("gradio", types.ModuleType("gradio"))
    path = Path(__file__).resolve().parent.parent / "scripts" / "pose3d.py"
    spec = importlib.util.spec_from_file_location("pose3d_script", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, shared, calls


class FakeResponse:
    def __init__(self, data, status=200):
        self.data, self.status = data, status

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def raise_for_status(self):
        if self.status != 200:
            raise RuntimeError(f"HTTP {self.status}")

    def iter_content(self, chunk_size):
        for i in range(0, len(self.data), chunk_size):
            yield self.data[i : i + chunk_size]


class ModelDownload(unittest.TestCase):
    def setUp(self):
        self.mod, self.shared, _ = load_script()
        self.dir = tempfile.mkdtemp()
        # a stand-in for the real file: the checks are pointed at it
        self.data = os.urandom(3 << 20)
        self.mod.MODEL_SIZE = len(self.data)
        self.mod.MODEL_SHA256 = hashlib.sha256(self.data).hexdigest()

    def test_finds_the_model_renamed_or_in_a_subfolder_but_not_the_outline_one(self):
        sub = Path(self.dir, "anima")
        sub.mkdir()
        Path(sub, "anima_3dpose_outline_4000.safetensors").write_bytes(b"x")
        self.assertIsNone(self.mod.find_model([self.dir, None, "/nowhere"]))
        Path(sub, "Anima_3dpose_7000.safetensors").write_bytes(b"x")
        self.assertTrue(self.mod.find_model([self.dir]).endswith("Anima_3dpose_7000.safetensors"))

    def test_downloads_and_checks(self):
        path = self.mod.download_model(self.dir, get=lambda *a, **k: FakeResponse(self.data), log=lambda m: None)
        self.assertEqual(Path(path).read_bytes(), self.data)
        self.assertEqual(os.listdir(self.dir), [self.mod.MODEL_FILE])

    def test_a_wrong_or_failed_download_leaves_nothing(self):
        for response in (FakeResponse(self.data[:-1]), FakeResponse(b"", status=404)):
            with self.assertRaises(Exception):
                self.mod.download_model(self.dir, get=lambda *a, **k: response, log=lambda m: None)
            self.assertEqual(os.listdir(self.dir), [])

    def test_ensure_model_downloads_only_when_missing_and_allowed(self):
        got = []
        self.mod.download_model = lambda folder: got.append(folder)
        self.mod.controlnet_dirs = lambda: [self.dir]
        self.shared.opts.data[self.mod.SETTING] = False
        self.mod.ensure_model()
        self.assertEqual(got, [])
        self.shared.opts.data[self.mod.SETTING] = True
        self.mod.ensure_model()
        self.assertEqual(got, [self.dir])
        Path(self.dir, "anima_3dpose_6200.safetensors").write_bytes(b"x")
        self.mod.ensure_model()
        self.assertEqual(got, [self.dir])


if __name__ == "__main__":
    unittest.main()
