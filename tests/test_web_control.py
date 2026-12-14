import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = PROJECT_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import web_control  # noqa: E402


class WebControllerTest(unittest.TestCase):
    def setUp(self):
        self.client = web_control.app.test_client()

    def test_controller_page_exposes_focused_station_editor(self):
        response = self.client.get("/")

        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        self.assertIn('id="selected-stations"', html)
        self.assertIn('id="station-search"', html)
        self.assertIn('id="rotation-seconds"', html)
        self.assertIn('id="refresh-seconds"', html)
        self.assertIn('href="/manifest.webmanifest"', html)
        self.assertNotIn('id="live-arrivals"', html)
        self.assertNotIn('id="schedule-preview"', html)
        self.assertNotIn('id="board-status-json"', html)

    def test_route_icon_endpoint_serves_shared_board_asset(self):
        response = self.client.get("/route-icons/F.png")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "image/png")
        self.assertGreater(len(response.data), 0)
        self.assertIn("max-age=2592000", response.headers.get("Cache-Control", ""))
        response.close()

    def test_manifest_is_served_from_root_with_install_metadata(self):
        response = self.client.get("/manifest.webmanifest")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "application/manifest+json")
        manifest = response.get_json()
        self.assertEqual(manifest["id"], "/")
        self.assertEqual(manifest["scope"], "/")
        self.assertEqual(manifest["display"], "standalone")
        self.assertTrue(any("maskable" in icon.get("purpose", "") for icon in manifest["icons"]))
        response.close()

    def test_service_worker_can_control_the_app_root(self):
        response = self.client.get("/service-worker.js")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "application/javascript")
        self.assertEqual(response.headers.get("Service-Worker-Allowed"), "/")
        self.assertIn("no-cache", response.headers.get("Cache-Control", ""))
        self.assertRegex(response.get_data(as_text=True), r'const CACHE_NAME = "mta-board-v\d+"')
        response.close()

    def test_controller_script_registers_the_root_service_worker(self):
        script = (SRC_DIR / "static" / "web_control.js").read_text(encoding="utf-8")

        self.assertIn('register("/service-worker.js", { scope: "/" })', script)
        self.assertIn("removeLegacyServiceWorkers", script)

    def test_missing_route_icon_returns_not_found(self):
        response = self.client.get("/route-icons/not-a-route.png")

        self.assertEqual(response.status_code, 404)


if __name__ == "__main__":
    unittest.main()
