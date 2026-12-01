// Erzeugt einmalig die Schlüssel für Handy-Mitteilungen (wird vom Installationsskript aufgerufen)
const k = require('web-push').generateVAPIDKeys();
console.log('VAPID_PUBLIC_KEY=' + k.publicKey);
console.log('VAPID_PRIVATE_KEY=' + k.privateKey);
