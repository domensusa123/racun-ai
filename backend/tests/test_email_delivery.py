"""Email transport tests; no real messages or live provider are used."""
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
import httpx
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import verification


class EmailDeliveryTest(unittest.TestCase):
    def test_requires_complete_provider_configuration(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(verification.ready())
            os.environ['RESEND_API_KEY']='test-not-a-real-key'
            self.assertFalse(verification.ready())
            os.environ['RESEND_FROM']='Račun AI <noreply@example.test>'
            self.assertTrue(verification.ready())
            self.assertEqual(verification.provider(),'resend')

    def test_resend_sends_verification_over_https(self):
        with patch.dict(os.environ,{'RESEND_API_KEY':'test-not-a-real-key','RESEND_FROM':'Račun AI <noreply@example.test>'},clear=True),patch.object(verification.httpx,'post') as post:
            post.return_value=httpx.Response(200,request=httpx.Request('POST','https://api.resend.com/emails'),json={'id':'test'})
            verification.deliver('recipient@example.test','client','0123456789')
            args,kwargs=post.call_args
            self.assertEqual(args,('https://api.resend.com/emails',))
            self.assertEqual(kwargs['headers']['Authorization'],'Bearer test-not-a-real-key')
            self.assertEqual(kwargs['json']['to'],['recipient@example.test'])
            self.assertIn('0123456789',kwargs['json']['text'])
            self.assertIn('potrditev e-naslova',kwargs['json']['subject'])
            verification.deliver('recipient@example.test','reset','0123456789')
            self.assertIn('ponastavitev gesla',post.call_args.kwargs['json']['subject'])

    def test_provider_error_does_not_expose_sensitive_payload(self):
        with patch.dict(os.environ,{'RESEND_API_KEY':'test-not-a-real-key','RESEND_FROM':'noreply@example.test'},clear=True),patch.object(verification.httpx,'post') as post:
            post.return_value=httpx.Response(403,request=httpx.Request('POST','https://api.resend.com/emails'),json={'message':'private content'})
            with self.assertRaisesRegex(RuntimeError,'Resend HTTP 403') as error:
                verification.deliver('recipient@example.test','client','0123456789')
            self.assertNotIn('private content',str(error.exception))
            self.assertNotIn('0123456789',str(error.exception))

    def test_existing_smtp_transport_remains_available(self):
        cfg={'SMTP_HOST':'smtp.example.test','SMTP_USER':'test','SMTP_PASSWORD':'not-a-real-password','SMTP_FROM':'noreply@example.test'}
        with patch.dict(os.environ,cfg,clear=True),patch.object(verification.smtplib,'SMTP_SSL') as smtp:
            self.assertEqual(verification.provider(),'smtp')
            verification.deliver('recipient@example.test','client','0123456789')
            server=smtp.return_value.__enter__.return_value
            server.login.assert_called_once_with('test','not-a-real-password')
            self.assertIn('0123456789',server.send_message.call_args.args[0].get_content())
