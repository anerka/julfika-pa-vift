# Julfika på vift

Ett 3D-spel i webbläsaren: bär fikabrickan genom ett julpyntat kontor, balansera julmust och godis och leverera varje beställning till rätt kollega. Allt i spelet är på svenska.

Byggt med Vite + TypeScript + Three.js.

## Starta lokalt

```bash
npm install
npm run dev
```

Öppna adressen som Vite skriver ut (oftast http://localhost:5173).

Övriga kommandon: `npm test` (enhetstester för brickfysik), `npm run build` (produktionsbygge i `dist/`), `npm run preview`.

## Styrning

| | Tangentbord | Xbox-kontroll |
|---|---|---|
| Gå | Piltangenter | Vänster spak |
| Interagera (köksdator, leverera, klappa Kåda) | E | A |
| Luta brickan (Svår nivå) | W A S D | Höger spak |
| Pausa | Esc | Menu |
| Menyer | Piltangenter + E / Esc | D-pad / vänster spak + A / B |

Spelet byter automatiskt mellan tangentbords- och kontrollsymboler.

## Spelet

1. Gå till köksdatorn och välj en beställning, packa brickan.
2. Bär brickan till rätt skrivbord och tryck E / A. Tappar du något räknas det av på poängen.
3. Under rundan händer saker på kontoret: en rullande kontorsstol, "Efter dig"-dansen i korridoren, hunden Kåda som nosar efter nötter och en vilsen besökare som du måste peka ut vägen åt. Fel eller för sent svar slår brickan ur händerna – beställningen ligger då kvar på köksdatorn.
4. Lätt nivå: brickan stabiliserar sig själv. Svår nivå: du lutar brickan själv.

## GitHub Pages (privat repo)

Workflow: `.github/workflows/pages.yml` bygger och publicerar vid varje push till `main`.

1. Repo → Settings → Pages → **Build and deployment → Source: GitHub Actions**.
2. Push till `main` (eller kör workflowet manuellt under Actions).
3. Adressen blir `https://anerka.github.io/julfika-pa-vift/`.

Obs: GitHub Pages för **privata** repon kräver betald plan (GitHub Pro/Team/Enterprise). På gratisplanen kan repot göras publikt (Settings → Danger zone → Change visibility), eller så körs spelet lokalt med `npm run dev`. Sajten byggs med `base: './'` så den fungerar under undersökvägen `/julfika-pa-vift/`.
