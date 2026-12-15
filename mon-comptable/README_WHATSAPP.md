# Guide de Configuration — Carte de Fidélité Digitale & Relance WhatsApp (Mon X.Y)

## 1. Modes disponibles (`WHATSAPP_PROVIDER`)
- **`dev` (par défaut)** : aucun appel réseau externe. Tous les messages (bienvenue, tampon, récompense, relance 14 jours) sont journalisés dans `whatsapp_messages` et visibles dans le tableau de bord Fidélité.
- **`meta`** : envoi réel via **WhatsApp Business Cloud API (Meta)**.

## 2. Configuration Meta WhatsApp Business Cloud API
1. Créez une application **Business** sur [Meta for Developers](https://developers.facebook.com/) et ajoutez le produit **WhatsApp**.
2. Récupérez votre **Phone Number ID** (`WHATSAPP_PHONE_NUMBER_ID`) et générez un **Permanent System User Access Token** (`WHATSAPP_CLOUD_ACCESS_TOKEN`).
3. Dans **WhatsApp Manager → Message Templates**, créez et faites approuver les 4 modèles en français (`fr`) :
   - `loyalty_welcome_fr` : `Bienvenue {{1}} chez {{2}} ! Voici votre carte de fidélité digitale : {{3}}`
   - `loyalty_stamp_added_fr` : `Bravo {{1}}, plus que {{2}} visites avant votre cadeau chez {{3}} !`
   - `loyalty_reward_ready_fr` : `Félicitations {{1}} ! Votre récompense ({{2}}) est disponible chez {{3}}.`
   - `loyalty_inactivity_reminder_fr` : `Tu nous manques, {{1}} ! Ta carte t'attend chez {{2}} : plus que {{3}} tampons.`
4. Configurez le **Webhook** dans Meta :
   - URL de rappel : `https://votre-api.monxy.cd/api/loyalty/webhooks/whatsapp`
   - Jeton de vérification : la valeur de `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
   - Abonnement : cochez `messages` (permet de traiter automatiquement les réponses `STOP` / `DESABONNER`).

## 3. Règles d'envoi & Sécurité intégrées
- **Plage horaire** : envois marketing/relances uniquement entre **08h00 et 19h00 (heure de Kinshasa, `Africa/Kinshasa`)**.
- **Relance d'inactivité** : détection quotidienne à `>= 14 jours` sans visite (paramétrable), répétée toutes les 2 semaines avec un **plafond strict de 3 relances d'affilée**.
- **Fiabilité** : clé d'idempotence unique par événement + **3 tentatives** automatiques en cas d'erreur réseau.
- **Sécurité & Confidentialité** : consentement tracé (date, IP, texte), QR personnel signé HMAC-SHA256 (`LOYALTY_QR_SECRET`), isolation stricte par `company_id`, et zéro donnée comptable exposée sur le portail public.

## 4. Variables d'environnement (`.env`)
Copiez `mon-comptable/.env.example` vers `.env` et renseignez vos clés `WHATSAPP_*` et `LOYALTY_QR_SECRET`.
