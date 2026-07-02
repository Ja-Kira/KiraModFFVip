# WebBuy (local)

This adds a minimal Node.js backend for authentication and a secure "Forgot Password" flow using Nodemailer.

Setup

1. Copy `.env.template` to `.env` and fill SMTP credentials (Gmail users: create an App Password or enable SMTP).
2. Install dependencies:

```bash
npm install
```

3. Run the app:

```bash
npm start
```

Endpoints

- `POST /api/register` {name,email,password}
- `POST /api/login` {email,password}
- `POST /api/forgot` {email}
- `POST /api/reset` {email,token,password}

Files added

- `server.js` Express server
- `users.json` simple storage
- `login.html`, `register.html`, `forgot.html`, `reset.html`

Security notes
- Passwords are hashed with `bcrypt`.
- Reset tokens expire after 1 hour.
- Don't commit `.env` with credentials.
