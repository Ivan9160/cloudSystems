const fs = require('node:fs');
const path = require('node:path');
const forge = require('node-forge');

const { pki } = forge;
const certDir = path.resolve(__dirname, '../certs');
const caCertPath = path.join(certDir, 'ca.pem');
const caKeyPath = path.join(certDir, 'ca-key.pem');

function serial() {
  return '01' + forge.util.bytesToHex(forge.random.getBytesSync(8));
}

function validity(cert, days) {
  cert.validity.notBefore = new Date(Date.now() - 5 * 60 * 1000);
  cert.validity.notAfter = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function loadOrCreateCa() {
  if (fs.existsSync(caCertPath) && fs.existsSync(caKeyPath)) {
    return {
      cert: pki.certificateFromPem(fs.readFileSync(caCertPath, 'utf8')),
      key: pki.privateKeyFromPem(fs.readFileSync(caKeyPath, 'utf8')),
      created: false
    };
  }

  const keys = pki.rsa.generateKeyPair(2048);
  const cert = pki.createCertificate();
  const attrs = [
    { name: 'commonName', value: 'CloudSync Local CA' },
    { name: 'organizationName', value: 'CloudSync Dev' }
  ];

  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  validity(cert, 3650);
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
    { name: 'subjectKeyIdentifier' }
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());

  fs.writeFileSync(caCertPath, pki.certificateToPem(cert));
  fs.writeFileSync(caKeyPath, pki.privateKeyToPem(keys.privateKey));
  return { cert, key: keys.privateKey, created: true };
}

function main() {
  fs.mkdirSync(certDir, { recursive: true });

  const ca = loadOrCreateCa();

  const keys = pki.rsa.generateKeyPair(2048);
  const cert = pki.createCertificate();

  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  validity(cert, 365);
  cert.setSubject([{ name: 'commonName', value: 'localhost' }]);
  cert.setIssuer(ca.cert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false, critical: true },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    {
      name: 'subjectAltName',
      altNames: [
        { type: 2, value: 'localhost' },
        { type: 7, ip: '127.0.0.1' },
        { type: 7, ip: '::1' }
      ]
    }
  ]);
  cert.sign(ca.key, forge.md.sha256.create());

  fs.writeFileSync(path.join(certDir, 'localhost.pem'), pki.certificateToPem(cert));
  fs.writeFileSync(path.join(certDir, 'localhost-key.pem'), pki.privateKeyToPem(keys.privateKey));

  console.log('Server certificate generated: certs/localhost.pem');
  console.log(
    ca.created
      ? 'New CA created: certs/ca.pem. Add it to trusted root certificates (one time).'
      : 'Existing CA reused: no changes to system trust needed.'
  );
}

main();