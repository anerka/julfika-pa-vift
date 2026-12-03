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
| Parera brickan med överkroppen | W A S D | Höger spak |
| **Spring** | **Shift** (vänster eller höger) | **Tryck på vänster spak (L3)** |
| Interagera (köksdator, leverera, ta upp / kasta ut Kåda) | E | A |
| Sparka ut Kåda (vid fönstret) | F | X |
| Tänd / släck dynamit (när du bär Kåda) | G | Y |
| Pausa | Esc | Menu |
| Menyer | Piltangenter + E / Esc | D-pad / vänster spak + A / B |

Spelet byter automatiskt mellan tangentbords- och kontrollsymboler.

**Omkoppling:** under **Kontroller** (huvudmenyn eller pausmenyn) kan spring och spark knytas till valfri tangent eller kontrollknapp ("Spring – tangentbord", "Spring – kontroll", "Sparka ut Kåda – tangentbord/kontroll", "Dynamit på Kåda – tangentbord/kontroll"). Där finns också **Spakar** som byter plats på gå och parera (vänster spak parerar, höger går) och **Återställ standard**. Valen sparas i webbläsaren (`julfika.controls`). Esc / B avbryter en omkoppling; Esc, E, Enter, Space och pilar samt A, B och Menu är reserverade.

## Spelet

1. Gå till köksdatorn och välj en beställning, packa brickan.
2. Bär brickan till rätt skrivbord och tryck E / A. Tappar du något räknas det av på poängen.
3. **Balans:** brickan har en mild, långsamt skiftande lutning (framåt, bakåt eller åt sidan) och gungar lite i takt med stegen. Lutar den – tryck balansspaken **åt motsatt håll** så jämnar den ut sig. Lutningen är aldrig mer än 45° åt något håll, och går alltid att få plan igen. Kroppens lutning följer brickan försiktigt och rätar upp sig av sig själv. Spring ger högre fart (uthållighetsmätaren **Spring** visas uppe till vänster) men gör brickan vildare.
4. Under rundan händer saker på kontoret: en rullande kontorsstol, "Efter dig"-dansen i korridoren, en vilsen besökare ("Var sitter Maja?") som du måste peka ut vägen åt, hunden **Kåda** och ibland **Grinchen**. Fler händelser kommer under varje leverans. Fel eller för sent svar slår brickan ur händerna – beställningen ligger då kvar på köksdatorn.
5. **Kåda:** knuffar bara till lite lätt. Utan bricka: **E / A** tar upp honom, bär honom till fönstret vid granen, sedan **E / A** *kastar ut* eller **F / X** *sparkar ut* honom. Han kommer tillbaka efter en stund. Släpp honom med E / A var som helst bort från fönstret.
   **Dynamit:** bär du Kåda trycker du **G / Y** för att tända en dynamitstav (släck med G / Y igen, den brinner annars ut efter 12 s). Tryck sedan **E / A** för att stoppa den i halsen på honom – då har du **3 sekunder** att springa. Kåda exploderar i vita bitar med rött blodstänk överallt, och tryckvågen knuffar dig efter avstånd: nära = tydlig knuff och en kort vacklan, ca 6 m bort = knappt märkbar. Du klarar dig alltid. Kåda är tillbaka efter ca 9 sekunder, hel och vit.
6. **Grinchen** dyker upp och jagar dig (längst 22 sekunder). Spring ifrån honom med spring-knappen: kommer du över 14 meter bort ger han upp och du får +10 poäng. Fångar han dig stjäl han en del av brickan och du stannar till en stund.
7. Fyra svårighetsgrader: **Lätt**, **Medel**, **Svår** och **Galenskap**. Ju högre grad, desto långsammare är det säkra tempot och desto mer lutar och driver brickan – du måste parera med W A S D (höger spak).

## Kontoret

Planlösningen följer ritningen med dörrar bara där de är markerade: tre djupa rum längst till vänster mot den långa korridoren, köket överst i mitten (med två små rum under och ett större längst ned), rummen österut mot det stora julgransrummet och de två höga rummen längst till höger. Fyra skrivbord finns i kontorsrummen, aldrig i köket.

## GitHub Pages (privat repo)

Workflow: `.github/workflows/pages.yml` bygger och publicerar vid varje push till `main`.

1. Repo → Settings → Pages → **Build and deployment → Source: GitHub Actions**.
2. Push till `main` (eller kör workflowet manuellt under Actions).
3. Adressen blir `https://anerka.github.io/julfika-pa-vift/`.

Obs: GitHub Pages för **privata** repon kräver betald plan (GitHub Pro/Team/Enterprise). På gratisplanen kan repot göras publikt (Settings → Danger zone → Change visibility), eller så körs spelet lokalt med `npm run dev`. Sajten byggs med `base: './'` så den fungerar under undersökvägen `/julfika-pa-vift/`.
