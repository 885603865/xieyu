"""Check the installer against sample virtual hosts. Never touch system paths."""
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch as mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ops'))
import baota

HOST = 'team.example.org'
HTTP = b'<VirtualHost *:80>\n  ServerName team.example.org\n</VirtualHost>\n'
TLS = b"""<VirtualHost *:443>
    ServerName SSL.team.example.org
    ServerAlias team.example.org
    DocumentRoot "/www/wwwroot/team.example.org"
    SSLEngine On
    IncludeOptional /www/server/panel/vhost/apache/proxy/team.example.org/*.conf
</VirtualHost>
"""
SITE = HTTP + TLS


class TestApache(unittest.TestCase):
    def test_config(self):
        self.assertEqual(baota.PROXY, (ROOT / 'ops/apache-https.conf.example').read_bytes())
        self.assertLess(baota.PROXY.index(b'"/.well-known/"'), baota.PROXY.index(b'ProxyPass "/"'))
        self.assertIn(b'ProxyRequests Off', baota.PROXY)
        self.assertIn(b'ProxyPreserveHost On', baota.PROXY)
        self.assertIn(b'127.0.0.1:3210/', baota.PROXY)

    def test_only_one_tls_block(self):
        for original in [SITE, SITE.replace(b'\n', b'\r\n')]:
            added = baota.patch(original, HOST)
            self.assertIn(baota.MARK.encode(), added)
            self.assertTrue(added.startswith(original.split(b'<VirtualHost *:443>')[0]))
            self.assertEqual(baota.patch(added, HOST), added)
            self.assertEqual(baota.patch(added, HOST, True), original)

    def test_reject_unsafe_targets(self):
        for host in ['a/b/c', '.', 'a..b', 'host:3210', 'localhost', '*.example.org',
                     'a.org%0a', '127.0.0.1', 'a.org?a=1', 'http://a.org', 'a.org\nX']:
            with self.assertRaises(baota.Stop):
                baota.parse_host(host)
        self.assertEqual(baota.parse_host('https://TEAM.EXAMPLE.ORG/'), HOST)
        for original in (HTTP, SITE + TLS, SITE.replace(b'SSLEngine On', b'SSLEngine Off'),
                         SITE.replace(b'ServerAlias', b'ServerAlias other.example.org'),
                         SITE.replace(b'SSLEngine', b'ProxyPass / http://localhost/\n SSLEngine'),
                         SITE.replace(b'/www/wwwroot/', b'/another/')):
            with self.assertRaises(baota.Stop):
                baota.patch(original, HOST)

    def test_backup_and_rollback(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            (root/'backups').mkdir()
            path = root/'host.conf'
            path.write_bytes(SITE)
            old = b'PUBLIC_ORIGIN=\n'
            origin = root/'origin.env'
            origin.write_bytes(old)
            new = baota.patch(SITE, HOST)
            plan = (path, SITE, new)
            with mock.object(baota, 'BASE', root), mock.object(baota, 'run') as run, \
                 mock.object(baota, 'healthy', side_effect=[True,False]):
                with self.assertRaises(baota.Stop):
                    baota.setup_site(HOST, plan)
                self.assertEqual(path.read_bytes(), SITE)
                self.assertEqual(origin.read_bytes(), old)
                self.assertEqual(next((root/'backups').glob('*.bak')).read_bytes(), SITE)
                self.assertEqual(sum(c.args[0][-1]=='graceful' for c in run.call_args_list), 2)
            with mock.object(baota, 'BASE', root), mock.object(baota, 'run'), \
                 mock.object(baota, 'healthy', return_value=True):
                baota.setup_site(HOST, plan)
                self.assertEqual(path.read_bytes(), new)
                baota.setup_site(HOST, (path, new, SITE), detach=True)
                self.assertEqual(path.read_bytes(), SITE)
                self.assertEqual(origin.read_bytes(), old)

    def test_no_clobber(self):
        with TemporaryDirectory() as d:
            target = Path(d) / 'host.conf'
            target.write_bytes(b'concurrent edit')
            with self.assertRaises(baota.Stop):
                baota.change(target, SITE, b'replacement')
            self.assertEqual(target.read_bytes(), b'concurrent edit')


if __name__ == '__main__':
    unittest.main()
