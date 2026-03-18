# ✦ Aurum Chat

Messagerie privée noir et dorée — temps réel, comptes utilisateurs, système d'amis.

## Stack technique

- **Backend** : Node.js + Express + Socket.IO
- **Base de données** : SQLite (via better-sqlite3, fichier local `aurum.db`)
- **Auth** : JWT stocké en cookie HttpOnly + localStorage
- **Temps réel** : WebSocket (Socket.IO)

## Installation

### 1. Prérequis
- Node.js v18 ou supérieur → https://nodejs.org

### 2. Cloner / télécharger le projet
Placez tous les fichiers dans un dossier `aurum/`.

### 3. Installer les dépendances
```bash
cd aurum
npm install
```

### 4. Configurer l'environnement (optionnel)
```bash
cp .env.example .env
# Éditez .env pour changer le port ou le JWT_SECRET
```

### 5. Lancer le serveur
```bash
# Mode production
npm start

# Mode développement (rechargement automatique)
npm run dev
```

### 6. Ouvrir dans le navigateur
```
http://localhost:3000
```

---

## Structure des fichiers

```
aurum/
├── server/
│   ├── index.js      ← Point d'entrée Express + Socket.IO
│   ├── db.js         ← SQLite : schéma & requêtes préparées
│   ├── auth.js       ← JWT : sign, verify, middlewares
│   ├── routes.js     ← Routes REST (auth, amis, messages)
│   └── socket.js     ← Événements WebSocket temps réel
├── public/
│   └── index.html    ← Frontend complet (SPA)
├── .env.example
├── .gitignore
└── package.json
```

---

## Fonctionnalités

| Fonctionnalité | Détail |
|---|---|
| Inscription / Connexion | JWT, mot de passe hashé (bcrypt) |
| Session persistante | Token stocké dans localStorage |
| Messagerie temps réel | Socket.IO, WebSocket |
| Historique | Persisté en SQLite |
| Statut en ligne | Mis à jour automatiquement |
| Système d'amis | Demande → accepter / refuser |
| Indicateur de frappe | "X est en train d'écrire…" |
| Responsive | Mobile, tablette, desktop |

---

## Pour aller plus loin

- **HTTPS** : utilisez un reverse proxy (nginx + Let's Encrypt) en production
- **Hébergement** : Railway, Render ou un VPS Ubuntu
- **Multi-serveurs** : remplacez better-sqlite3 par PostgreSQL + Redis adapter pour Socket.IO
