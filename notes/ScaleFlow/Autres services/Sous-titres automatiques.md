---
tags: [autres-services, whisper-large-v3-turbo, groq-transcription]
source: CLAUDE.md
---

# Sous-titres automatiques

- Onglet accessible aux **owner et admin uniquement** (pas member/viewer).
- Transcription via Groq `whisper-large-v3-turbo` avec timestamps au niveau mot.
- En production web : proxy Vercel `/api/groq-transcription.js` pour contourner le blocage CORS de Groq sur les uploads multipart.
  - Vidéo depuis la banque : on envoie l'URL signée (le serveur fetch lui-même côté serveur).
  - Fichier local : encodé en base64 et envoyé au proxy (limite 25 MB).
- En Electron : IPC `groq-transcription` dans le main process (pas de CORS).

## Liens

- Rubrique : [[Autres services]]
- Fichiers : `api/groq-transcription.js`
