#!/usr/bin/env node
// Make the key pair that lets the server send push notifications. Run once, put the three lines in your server environment.
//   node scripts/gen-vapid.mjs
import { generateVapidKeys } from '../server/src/lib/pushCore.js'

const k = generateVapidKeys()
console.log('Add these to your server environment (Vercel > Settings > Environment Variables, or server/.env):\n')
console.log(`VAPID_PUBLIC_KEY=${k.publicKey}`)
console.log(`VAPID_PRIVATE_KEY=${k.privateKey}`)
console.log('VAPID_SUBJECT=mailto:you@yourdomain.com\n')
console.log('Keep the private key secret. If you ever change these keys, everyone has to turn notifications on again.')
