# Respuesta a App Review (Guideline 2.1 - Information Needed)

Pegar el texto en inglés de abajo en dos lugares:
1. La respuesta en App Store Connect (Resolution Center).
2. App Store Connect → la versión → App Review Information → Notes.

Antes de enviar, completá lo que está entre [CORCHETES] y resolvé los pendientes de la sección final.

---

## Texto para Apple (inglés)

Hello, thank you for the review. Here is the requested information.

**1. Screen recording**
Recorded on a physical iPhone running iOS [VERSIÓN]: [LINK AL VIDEO o "attached"].
The recording starts at app launch and shows:
- Onboarding and playing a quiz as a guest
- Account creation and login (email, Sign in with Apple)
- The main flow: categories, a quiz with Bible and Catechism references, ranking, the daily challenge and Versus mode
- Communities: creating a room (accepting the community rules), and reporting a post or room and blocking its author from the "⋯" menu
- Account deletion: Profile → Delete account

**2. Purpose and target audience**
Trivia Católica is a free educational quiz game about the Catholic faith: the Old and New Testament, saints, sacraments, liturgy and the Virgin Mary.
It is for Catholic teens and adults, catechists, parishes and families who want to learn or review their faith in a playful way.
Every answer shows its source in the Bible and the Catechism of the Catholic Church, so the user learns while playing instead of only guessing.
The app also offers a daily challenge based on the Gospel of the day, rankings and friendly quiz duels between friends.

**3. How to access the main features**
- No login is required to try the app. The user can play one full quiz as a guest.
- To keep progress, the user creates an account with email (password or a one-time code), Sign in with Apple or Google.
- Demo account: email [EMAIL DEMO] / password [CONTRASEÑA DEMO].
- Main features:
  - Home → choose a category → play a quiz
  - Home → Daily challenge
  - Ranking tab
  - Versus: challenge another user by @username
  - Communities tab: join with an invite code or create a community
  - Moderation: every post and room has a "⋯" menu to report it (with a reason) or block its author. Reported content and blocked users are hidden immediately, blocked users can be unblocked from Profile, and we review every report within 24 hours from our admin panel. Users accept the community rules (Terms, section 4) when they create a room.
- Account deletion: Profile → scroll to the bottom → Delete account → confirm. This permanently deletes the account and its data.

**4. External services**
- Supabase: authentication, database and server functions
- Sign in with Apple and Google Sign-In: login
- Expo (EAS) Push Notifications, using APNs and Firebase Cloud Messaging: notifications
- Google Gemini API, server-side only: generates the daily challenge questions from the Gospel of the day, some quiz questions and short news summaries. Each question cites its Bible or Catechism source. Users do not interact with the AI directly.
- Public RSS feeds from Vatican News, ACI Prensa and Aleteia: the news section shows headlines and links to the original articles.

**5. Regional differences**
The app works the same in all regions. Content is available in Spanish, English and Portuguese, following the device language. The ranking can be filtered by country, but no feature is restricted by region.

**6. Regulated industry / third-party material**
The app does not operate in a regulated industry. Bible and Catechism content appears as short references and quotations for educational purposes, with the source cited (book, chapter and verse, or Catechism paragraph number). News items show only the headline, a short summary and a link to the original publisher.

**7. In-App Purchase**
This version has no In-App Purchases and no paid features. All content is free and unlimited. Subscriptions may be added in a future version through Apple In-App Purchase.

Thank you!

---

## Pendientes antes de responder (por qué los rechazarían de nuevo)

1. **Plan Pro: resuelto con la opción B.**
   - `PAYWALL_ENABLED = false` en `src/constants/features.ts`: la app sale gratis, sin límites diarios y sin pantallas de Pro.
   - Las suscripciones Pro Anual y Pro Mensual ya están creadas en App Store Connect. **No las adjuntes a esta versión**: quedan "En preparación" hasta que el acuerdo de apps pagas esté activo.
   - Hace falta un build nuevo de iOS con este cambio antes de responder.
2. **Denunciar y bloquear en comunidades (1.2): hecho.**
   - Menú «⋯» en cada publicación y en la cabecera de la sala: denunciar (con motivo), bloquear al autor y, para el creador, borrar la publicación.
   - Lo denunciado y lo de usuarios bloqueados se oculta al instante; los bloqueados se desbloquean desde Perfil.
   - Al crear una sala se aceptan las normas de la comunidad (términos, sección 4).
   - Las denuncias llegan al panel admin (pestaña «Denuncias») para revisarlas en menos de 24 horas.
   - Falta publicar el panel y la web de términos (`npm run deploy` en `admin/` y `vercel deploy --prod` en `landing/`).
3. **Capturas (2.3.3).**
   - Las capturas actuales son de presentación: personaje con un celular ilustrado. Apple pide que muestren la app real en uso.
   - Conviene reemplazarlas por pantallas reales, con o sin el título arriba.
4. **Cuenta demo.** Crear una cuenta de prueba con progreso cargado y poner sus datos en el punto 3.
5. **Video.** Grabarlo en un iPhone real (Centro de control → Grabar pantalla), siguiendo el orden del punto 1. Subirlo a un link (por ejemplo Google Drive o YouTube oculto) o adjuntarlo.
