# CoșSmart MD — Comparator Inteligent de Cumpărături (Bălți & Chișinău)

Aplicație web optimizată pentru telefon și calculator care combină produsele din **19 rețele de magazine din Bălți și Chișinău** cu calculul real al combustibilului, reguli exacte pentru promoțiile multi-bucată și rutare circulară multi-magazin.

## Funcționalități principale
- **Orașe suportate**: Bălți & Chișinău (19 rețele: *Linella, Local, Slavena, Kaufland, METRO, Bonus, Fourchette, Casa Curată, Bucuria, Victoria 24/24, Primul, Cip Market, Prometeu, JYSK, Terminal, Briliant, Nr1, Fidesco, Velmart*).
- **Filtrare după programul de lucru**: „Acum” sau la o oră anume (noaptea rămân deschise magazinele 24/24 precum *Victoria*).
- **Calcul real al drumului + combustibil**: implicit `7.5 L/100 km` și `28 lei/L` (ajustabil + mod *Pe jos / Troleibuz*).
- **3 moduri de alegere**: *Optim (Drum + Preț)*, *Cel mai apropiat*, *Cel mai econom la raft*.
- **Traseu circular multi-magazin**: aranjează opririle pe un singur drum dus-întors (TSP round-trip) fără cercuri inutile prin oraș + buton direct **Deschide în Google Maps**.
- **Cele două bonuri (Standard vs Recomandat)**:
  - **Bonul Standard**: cel mai mic cost total la casă; dacă 2 bucăți costă egal sau mai puțin decât 1 bucată (`1=20, 2=19` sau `1=20, 2=20`), cantitatea se ajustează automat.
  - **Bonul Recomandat**: propune pachetele multi-buy (`2–3 buc`) și ofertele avantajoase (ex. *Milka 1+1* la Kaufland vs `18 lei` la Local).
- **Prețuri fixe și aproximative + Moderare Admin**: orice utilizator poate propune o modificare de preț (cu autentificare Google), iar Adminul o acceptă sau o respinge din Panoul Admin.
- **Portofel local Carduri QR (`IndexedDB`)**: bifează cardurile de reducere și încarcă poze cu codul QR/codul de bare — salvate 100% privat în browser, cu afișare mare la casă.
- **Fără conturi pentru cumpărături**: coșul, setările și istoricul bonurilor se salvează local pe fiecare browser.
- **Partajare link**, **3 limbi (`RO / RU / EN`)**, **Fon Alb / Negru**.

## Rulare locală
```bash
npm install
# Configurează .env cu VITE_GOOGLE_MAPS_API_KEY, VITE_GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID și GOOGLE_MAPS_API_KEY
npm run build
npm start
```

> **Notă**: Nu adăuga fișierul `.env` în Git. Proiectul necesită chei restricționate Google Maps Platform și configurația `firebase-applet-config.json`.
