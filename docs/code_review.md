# Revue de code

Date : 2026-12-13.
Portée : tout le code du projet (`pm/backend`, `pm/frontend`, `pm/scripts`, Docker, docs).
Contexte : MVP marqué comme terminé le 2026-12-12 (voir `docs/PLAN.md`). Cette revue ne remet pas en cause le périmètre MVP : elle recense ce qui pourrait casser, poser un problème de sécurité, ou être amélioré si le projet dépasse le cadre du cours.

Légende des priorités :
- **P1** : bug ou risque réel, à corriger.
- **P2** : qualité / robustesse, à corriger si on continue le projet.
- **P3** : confort / cosmétique.

---

## 1. Résumé exécutif

Le code est propre, lisible, cohérent avec les standards énoncés dans `AGENTS.md` (simplicité, pas de défensif inutile, concision). L'architecture est bien choisie pour un MVP : un seul conteneur, un seul document JSON par board, Pydantic + Structured Outputs pour encadrer l'IA. Les tests couvrent les parcours principaux côté backend et frontend (unit + e2e Playwright).

Les points qui méritent une action sont pour la plupart :
- des manques de **gestion d'erreur côté UI** (écrans vides quand `getBoard` ou `getUsername` échouent, saves silencieusement perdus) ;
- des **fuites potentielles d'information** dans les messages d'erreur renvoyés au client ;
- l'**absence de debouncing** sur la sauvegarde du titre de colonne, qui envoie une requête PUT par frappe.

Aucun des points relevés ne compromet le fonctionnement démontré ; ce sont des choses à traiter si on fait vivre l'app au-delà du cours.

## 2. Points forts à conserver

- Modèle de données unifié : `BoardData` (TS) ↔ `Board` (Pydantic) ↔ colonne `data` JSON ont la même forme. Facile à raisonner.
- Validation serveur stricte dans `Board.cards_match_columns` et `from_ai_board` : impossible d'enregistrer un board incohérent, même via l'IA.
- Structured Outputs + `provider.require_parameters` : l'app échoue fort plutôt que de recevoir du texte libre.
- `saveQueue` (`KanbanBoard.tsx:35`) qui sérialise les PUT : une sauvegarde plus ancienne ne peut pas écraser une plus récente.
- Tests e2e Playwright qui attendent explicitement la réponse PUT (`saved()` dans `kanban.spec.ts`) plutôt que des `waitForTimeout`. C'est plus fiable.
- `.dockerignore` présent et complet ; `uv.lock` et `package-lock.json` versionnés ; build Docker reproductible.
- Séparation nette `AIBoard` / `Board` dans `models.py` : l'IA voit une structure imbriquée (cartes sous colonnes) qui rend un board incohérent impossible à exprimer.

---

## 3. Sécurité

### 3.1 [P2] Message d'erreur IA renvoyé tel quel au client

`backend/app/main.py:92`
```python
raise HTTPException(status_code=502, detail=f"The AI request failed: {error}")
```
Le `str(error)` d'une `OpenAIError` peut inclure l'URL OpenRouter, parfois un fragment de header ou le corps brut de la réponse. Pour un MVP local c'est tolérable ; dès que l'app sort du poste local, préférer :

```python
raise HTTPException(status_code=502, detail="The AI request failed.")
```
et logger l'erreur complète côté serveur. Même remarque pour le test `test_ai_failure_is_reported` qui vérifie actuellement `"connection refused" in detail` : il faudrait tester le code 502 plus un log, pas le détail du message.

### 3.2 [P2] Cookie de session sans `secure=True`

`backend/app/main.py:58`
```python
response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax")
```
Correct pour `http://localhost:8000` (sinon le cookie serait refusé). Si le projet est un jour servi en HTTPS, ajouter `secure=True` (conditionné à un env var, ou toujours à `True` en reposant sur le reverse proxy).

### 3.3 [P3] Pas d'expiration des sessions

La table `sessions` ne stocke pas de `created_at` ni d'`expires_at`. Un token reste valide pour toujours jusqu'à `logout` explicite. Pour un MVP local c'est acceptable, mais à documenter si on étend le périmètre.

### 3.4 [P3] Tokens de session en clair en base

`token TEXT PRIMARY KEY`. Un attaquant avec accès lecture à `data/pm.db` peut usurper des sessions. Pour SQLite local c'est équivalent au risque d'accès au fichier de toute façon. En prod multi-user il faudrait hasher (SHA-256 du token stocké, token clair envoyé dans le cookie).

### 3.5 [P3] Pas de rate limiting sur `/api/login`

Les credentials sont hardcodés `user`/`password`, donc pas un vrai risque ici. À noter au cas où les credentials deviennent réels.

---

## 4. Backend (FastAPI)

### 4.1 [P2] `except (OpenAIError, ValueError)` trop large

`backend/app/main.py:91`
```python
except (OpenAIError, ValueError) as error:
    raise HTTPException(status_code=502, ...)
```
Attraper `ValueError` masque toute `ValueError` levée dans `ai.chat` (y compris celles non liées à OpenRouter : parsing JSON, accès dict, etc.). Soit on restreint à `OpenAIError` et on laisse remonter les `ValueError` en 500, soit on documente précisément ce que `ValueError` représente ici (aujourd'hui rien ne la lève explicitement).

### 4.2 [P2] `ai.chat` ne gère pas `parsed is None`

`backend/app/ai.py:49`
```python
return completion.choices[0].message.parsed
```
Avec `completions.parse`, `parsed` peut être `None` si le modèle produit un refus ou si l'appel n'a pas pu parser la réponse en JSON strict. Le retour `None` remonterait jusqu'à `main.py` qui ferait `result.reply` → `AttributeError` → 500. Ajouter :

```python
message = completion.choices[0].message
if message.parsed is None:
    raise ValueError(message.refusal or "No structured output returned")
return message.parsed
```

### 4.3 [P2] `db.create_session` fait plus que son nom

`backend/app/db.py:44` crée le user, le board par défaut *et* la session. Un lecteur appelé à maintenir ce code ne devinera pas qu'un appel à `create_session("alice")` crée aussi `alice` et son board. Renommer en `sign_in_or_create_user` (ou séparer en deux fonctions : `ensure_user`, `create_session`) rend l'intention explicite.

### 4.4 [P3] Client OpenAI reconstruit à chaque appel

`backend/app/ai.py:28-32` : `client()` ouvre un nouveau client HTTPX pour chaque message. Faible impact à ce volume mais trivial à corriger via `@functools.cache`.

### 4.5 [P3] Pas de logging

Zéro `logging.getLogger`. Pour un MVP démonstrable c'est OK ; dès qu'une erreur IA ou de DB passe, on n'a aucune trace côté serveur. Ajouter un logger minimal dans `ai.py` et dans les `except` de `main.py`.

### 4.6 [P3] Modèle IA obsolète

`backend/app/ai.py:9` : `nvidia/nemotron-3.5-super-vl:free`. Les modèles "free" d'OpenRouter disparaissent régulièrement. Prévoir au moins un commentaire `TODO vérifier le modèle gratuit disponible` et un message d'erreur clair si OpenRouter répond 404 "no such model".

### 4.7 [P3] `get_session_user` renvoie un tuple non typé

`backend/app/db.py:62-69` renvoie `tuple[int, str] | None`. À l'appel (`main.py:42`), on extrait par index : `row[0]`, `row[1]`. Un `NamedTuple` ou un petit dataclass rendrait l'appel plus lisible et empêcherait un futur bug d'ordre.

---

## 5. Frontend (Next.js / React)

### 5.1 [P1] Écran blanc permanent si `getUsername` ou `getBoard` échoue

`frontend/src/components/App.tsx:13-17` :
```ts
useEffect(() => {
  getUsername().then((username) =>
    setSession(username ? "signedIn" : "signedOut")
  );
}, []);
```
Si `fetch` échoue (backend indispo, réseau coupé), la promesse rejette, `setSession` n'est jamais appelé, `session` reste à `"loading"` et `App` renvoie `null` → écran complètement vide, sans message. Idem pour `getBoard` dans `KanbanBoard.tsx:48-50` : si l'API rate, `board` reste `null`, retour `null`, écran vide.

À faire :
- ajouter un état `"error"` dans `Session` et un petit composant qui affiche "Impossible de charger : vérifiez que le serveur tourne" avec un bouton Réessayer ;
- ajouter un `.catch` sur `getBoard` qui affiche le même type de message dans `KanbanBoard`.

### 5.2 [P1] Les erreurs de sauvegarde sont silencieusement avalées

`frontend/src/components/KanbanBoard.tsx:52-60` :
```ts
saveQueue.current = saveQueue.current
  .catch(() => {})
  .then(() => saveBoard(board));
```
Le `.catch(() => {})` permet au prochain save de partir, mais le user n'est jamais prévenu qu'une modification n'a pas été persistée. Conséquence pratique : on édite une carte, le backend est down, l'écran continue à montrer la version éditée, puis au reload tout est perdu.

À faire : garder un état `saveError`, afficher un banner "Dernière sauvegarde échouée, nouvelle tentative…", et retry (ou au moins afficher le dernier succès).

### 5.3 [P2] Sauvegarde à chaque frappe sur le titre de colonne

`KanbanColumn.tsx:44-49` : chaque `onChange` déclenche `onRename` qui met à jour le board, ce qui déclenche l'effet de `KanbanBoard.tsx:52` et donc `saveBoard`. Taper « Shipped » envoie 7 PUT. Les tests le confirment d'ailleurs : `test_card_is_still_renamed` dans `kanban.spec.ts:138-148` attend `networkidle` parce que « la dernière sauvegarde porte le nom complet ».

À faire : debouncer la sauvegarde (par exemple 300 ms via `useEffect` + `setTimeout`) ou saver au `onBlur` de l'input. Attention à conserver la sérialisation via `saveQueue`.

### 5.4 [P2] `getBoard` crashe sur 401/500

`frontend/src/lib/api.ts:32-33` :
```ts
export const getBoard = async (): Promise<BoardData> =>
  (await fetch("/api/board")).json();
```
Si la session a expiré (ou autre erreur), `fetch` répond 401 avec un corps `{"detail": "..."}`, `.json()` renvoie ce corps, et il se fait muter en `BoardData` → `board.columns` est `undefined` au render. Devrait au minimum tester `response.ok` et renvoyer `null` (type `Promise<BoardData | null>`), géré en upstream.

### 5.5 [P3] `h4` pour les titres de cartes

`KanbanCard.tsx:95` utilise `<h4>` alors que la hiérarchie est h1 (header de page) → section non titrée → h4. Préférer `h3` (titre de carte dans une colonne) ou laisser du texte non-heading si la hiérarchie n'a pas de sens ici.

### 5.6 [P3] Drag and drop non accessible au clavier

`KanbanBoard.tsx:37-41` n'enregistre qu'un `PointerSensor`. `@dnd-kit` fournit un `KeyboardSensor` qui permet de déplacer les cartes au clavier — important pour l'accessibilité et facile à ajouter.

### 5.7 [P3] `handleAddCard` écrase un `details` vide par un placeholder

`KanbanBoard.tsx:102` :
```ts
[id]: { id, title, details: details || "No details yet." },
```
Surprenant : le formulaire laisse l'utilisateur soumettre un `details` vide, et un placeholder apparaît sur la carte sans qu'il l'ait tapé. Soit on l'enlève et on autorise les cartes sans détails (la boucle d'édition s'en charge via placeholder HTML), soit on documente.

### 5.8 [P3] Pas de bouton « Nouvelle conversation » dans la sidebar chat

L'historique s'accumule tant que la page est ouverte. Pour un vrai usage on voudrait au moins un bouton « Vider la conversation » (la conversation n'est pas persistée, donc un simple `setMessages([])`).

### 5.9 [P3] `data-testid` sur un `<article>` sans role

`KanbanCard.tsx:54` et `KanbanColumn.tsx:34` exposent les `data-testid` pour Playwright. C'est correct ; noter juste que les e2e dépendent de ces attributs, donc toute refonte de composant doit les préserver (déjà rappelé dans `frontend/AGENTS.md`).

---

## 6. Tests

### 6.1 [P2] Les tests `test_ai_live` ne valident pas le refus de l'IA

Le test `test_model_can_add_a_card` s'attend à ce que `result.board` soit non-`None`. Si le modèle (free) décide de répondre en texte, le test crashe en `from_ai_board(board, None)` au lieu de skip ou de décrire clairement. Protéger avec `pytest.skip` si `result.board is None`, en expliquant que le modèle n'a pas respecté la consigne.

### 6.2 [P3] Pas de test d'erreur réseau côté frontend

Aucun test ne simule un `saveBoard` qui rejette. C'est le scénario du point 5.2 : écrire un test (mock `saveBoard` qui `mockRejectedValue`) qui vérifie qu'un message d'erreur apparaît quand l'implémentation existera.

### 6.3 [P3] Pas de test pour deux sessions actives du même user

`create_session` autorise plusieurs sessions pour un même user (deux `INSERT` successifs, pas de contrainte d'unicité). Ajouter un test qui le confirme (logout ne tue que *la* session courante, pas toutes les sessions).

### 6.4 [P3] `test_app.py` est squelettique

Trois tests seulement, dont deux dépendent du fixture `app_env` et du mock de `static/`. Pas de test d'OpenAPI, de 404 sur asset statique manquant, etc. OK pour un MVP.

---

## 7. Infrastructure / Docker

### 7.1 [P2] Le conteneur tourne en root

`Dockerfile:10` passe à `python:3.13-slim` sans `USER`. L'app écrit dans `/app/data` et sert sur le port 8000 : aucune raison de rester root. Ajouter :
```dockerfile
RUN useradd --system --home /app --no-create-home app && chown -R app /app
USER app
```
(après `COPY` pour que les fichiers aient les bons droits).

### 7.2 [P3] Pas de healthcheck Docker

`compose.yaml` pourrait utiliser `/api/health` pour qu'un orchestrateur sache quand le conteneur est prêt :
```yaml
healthcheck:
  test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]
  interval: 10s
  timeout: 2s
  retries: 5
```

### 7.3 [P3] Pas de limite de ressources dans `compose.yaml`

Pour un poste de dev, aucun problème. À noter si on déploie.

---

## 8. Documentation

- `README.md` : concis, bien. Rien à changer.
- `AGENTS.md` racine et par dossier : complets, cohérents.
- `docs/PLAN.md` : bien tenu, statut à jour.
- `docs/DATABASE.md` : clair.
- `docs/schema.json` : décrit bien la forme JSON. La note « Keyed by card id » pourrait être formalisée par un `patternProperties` si ce schema est un jour utilisé par un validateur.

Rien à faire en priorité, c'est un des points forts du projet.

---

## 9. Plan d'actions suggéré (par priorité)

### À faire si on reprend le projet (P1)
- [ ] Afficher un état d'erreur quand `getUsername` ou `getBoard` échoue, plutôt qu'un écran blanc (`App.tsx`, `KanbanBoard.tsx`). Voir §5.1.
- [ ] Signaler à l'utilisateur quand `saveBoard` échoue et retry (`KanbanBoard.tsx`). Voir §5.2.

### Robustesse (P2)
- [ ] Ne plus renvoyer `str(error)` dans le `detail` de `/api/chat` (§3.1).
- [ ] Ajouter `secure=True` au cookie session quand `HTTPS=1` ou similaire (§3.2).
- [ ] Restreindre le `except` dans `/api/chat` et gérer `parsed is None` dans `ai.chat` (§4.1, §4.2).
- [ ] Debouncer la sauvegarde du titre de colonne (§5.3).
- [ ] Gérer `response.ok` dans `api.ts::getBoard` (§5.4).
- [ ] Faire tourner le conteneur sous un user non-root (§7.1).

### Qualité / confort (P3)
- [ ] Renommer `db.create_session` → `sign_in_or_create_user` ou séparer en deux fonctions (§4.3).
- [ ] Mettre en cache le client OpenAI (§4.4).
- [ ] Ajouter un logger minimal côté backend (§4.5).
- [ ] Documenter la stratégie de choix du modèle gratuit + fallback (§4.6).
- [ ] Typage nommé pour `get_session_user` (§4.7).
- [ ] Hiérarchie de headings propre côté UI (§5.5).
- [ ] `KeyboardSensor` pour le drag and drop (§5.6).
- [ ] Soit retirer, soit documenter le placeholder « No details yet. » (§5.7).
- [ ] Bouton « Nouvelle conversation » dans la sidebar (§5.8).
- [ ] Healthcheck Docker (§7.2).
- [ ] Protéger `test_ai_live::test_model_can_add_a_card` contre un refus du modèle (§6.1).
- [ ] Test frontend pour l'erreur de save (§6.2).
- [ ] Test backend pour deux sessions actives du même user (§6.3).

---

## 10. Hors périmètre (noté pour mémoire)

Choses explicitement sorties du scope dans `PLAN.md` ou `AGENTS.md` et qu'il n'y a pas de raison de rouvrir :
- Un seul board par user, credentials hardcodés : documenté comme contrainte MVP.
- Historique de chat non persisté : documenté comme décision.
- `AIColumn`/`AIBoard` séparés du `Board` du frontend : justifié dans `models.py`.
- Un seul modèle IA, pas de choix utilisateur : scope MVP.