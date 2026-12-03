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
| Parera brickan med överkroppen | W A S D | Höger spak |
| Pausa | Esc | Menu |
| Menyer | Piltangenter + E / Esc | D-pad / vänster spak + A / B |

Spelet byter automatiskt mellan tangentbords- och kontrollsymboler.

## Spelet

1. Gå till köksdatorn och välj en beställning, packa brickan.
2. Bär brickan till rätt skrivbord och tryck E / A. Tappar du något räknas det av på poängen.
3. Under rundan händer saker på kontoret: en rullande kontorsstol, "Efter dig"-dansen i korridoren, hunden Kåda som nosar efter nötter och en vilsen besökare som du måste peka ut vägen åt. Fel eller för sent svar slår brickan ur händerna – beställningen ligger då kvar på köksdatorn.
4. Fyra svårighetsgrader: **Lätt**, **Medel**, **Svår** och **Galenskap**. Ju högre grad, desto långsammare är det säkra tempot och desto mer lutar brickan när du går framåt/bakåt och svänger – du måste parera med W A S D (höger spak). Hunden, stolen, "Efter dig"-dansen och besökaren slår också hårdare.

## Kontoret

Planlösningen följer ritningen med dörrar bara där de är markerade: tre rum längst till vänster mot den långa korridoren, köket överst i mitten (med ett rum under), rummen österut mot det stora julgransrummet och de två höga rummen längst till höger. Det stora rummet längst ned i mitten är stängt (ingen dörr på ritningen). Fyra skrivbord finns i kontorsrummen, aldrig i köket.

## GitHub Pages (privat repo)

Workflow: `.github/workflows/pages.yml` bygger och publicerar vid varje push till `main`.

1. Repo → Settings → Pages → **Build and deployment → Source: GitHub Actions**.
2. Push till `main` (eller kör workflowet manuellt under Actions).
3. Adressen blir `https://anerka.github.io/julfika-pa-vift/`.

Obs: GitHub Pages för **privata** repon kräver betald plan (GitHub Pro/Team/Enterprise). På gratisplanen kan repot göras publikt (Settings → Danger zone → Change visibility), eller så körs spelet lokalt med `npm run dev`. Sajten byggs med `base: './'` så den fungerar under undersökvägen `/julfika-pa-vift/`.
