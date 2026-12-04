# Typer Skoków 2026/27 — Tomek · Magda · Kuba

Ta sama architektura co typery F1 i Premier League: strona na GitHub Pages, a w tle Apps Script z Arkuszem Google. Wyniki pobierają się ze stron bazy FIS co godzinę.

## Regulamin (na konkurs indywidualny PŚ mężczyzn, nr 5–27)
- **TOP 5:** 3 pkt za skoczka na dokładnym miejscu, 1 pkt za skoczka w piątce na innym miejscu (maks. 15)
- **Najlepszy Polak:** 2 pkt za nazwisko, 3 pkt za jego miejsce (maks. 5). Punkty za miejsce liczą się także przy złym nazwisku (`POLAK_MIEJSCE_NIEZALEZNE = true` w Code.gs)
- **Bonus TCS:** 5 pkt za zwycięzcę całego Turnieju, typ do startu Oberstdorfu
- Typy przyjmowane są do startu 1. serii i nie można ich poprawiać. Cudze typy widać po obstawieniu własnego albo po starcie konkursu. Remis na miejscu (ex aequo) liczy się według oficjalnych miejsc.

## Wdrożenie (ok. 10 minut)

### 1. Arkusz i backend
1. Na sheets.google.com utwórz nowy arkusz, np. „Typer Skoki 26/27”.
2. Wejdź w **Rozszerzenia → Apps Script**, usuń zawartość pliku `Kod.gs` i wklej cały `Code.gs`, a potem zapisz.
3. Wybierz u góry funkcję **`setup`** i kliknij **Uruchom**. Zatwierdź uprawnienia (Zaawansowane → Przejdź do projektu).
   - Ta funkcja tworzy zakładki z terminarzem i graczami, zakłada wyzwalacz co godzinę i próbuje pobrać kalendarz oraz listę skoczków z FIS.
4. Uruchom funkcję **`testFIS`** i otwórz **Dziennik wykonywania**. Jeśli widzisz liczbę eventów, konkursy i wyniki z nazwiskami, automat działa. Jeśli pojawia się błąd, przejdź do „Planu B” poniżej.
5. W zakładce **Gracze** wpisz PIN-y w kolumnie C (najlepiej jako tekst, np. z apostrofem: `'1234`).
6. Kliknij **Wdróż → Nowe wdrożenie → Aplikacja internetowa**. Ustaw „Wykonaj jako: Ja” i „Kto ma dostęp: Każdy”, potem **Wdróż** i skopiuj adres kończący się na `/exec`.

### 2. Strona
1. W `index.html` podmień `TUTAJ_WKLEJ_ADRES_EXEC` na adres `/exec`.
2. Na GitHubie utwórz repozytorium, np. `typer-skoki`, i wgraj do niego `index.html`.
3. Wejdź w **Settings → Pages → Deploy from a branch**, wybierz `main` i `/ (root)`. Strona będzie pod adresem `https://fiedorowicz.github.io/typer-skoki/`.

## Obsługa
- **Godziny startu** poprawiają się same z FIS co 3 godziny. Możesz je też zmienić ręcznie w zakładce *Konkursy* (kolumna E).
- **Plan B dla wyników:** jeśli FIS nie da się pobrać, po konkursie wpisz w *Konkursy* kolumny P1–P5 (nazwiska w formacie z zakładki *Skoczkowie*, np. `EMBACHER Stephan`), *Najlepszy Polak* oraz *Miejsce Polaka*. Ręczny wpis ma pierwszeństwo, a punkty przeliczą się od razu.
- **Odwołany konkurs:** wpisz `odwołany` w kolumnie *Status*. Konkurs wypadnie z punktacji.
- **Brakujący skoczek na liście:** dopisz wiersz w zakładce *Skoczkowie* (nazwisko w formacie FIS plus kraj, np. `POL`). Po udanym pobraniu wyników z FIS lista uzupełnia się sama.
- **Zwycięzca TCS** wylicza się sam z sumy punktów czterech konkursów. W razie potrzeby można go nadpisać w zakładce *Ustawienia*.
- **Po zmianie kodu** wejdź w Wdróż → Zarządzaj wdrożeniami → edytuj (ołówek) → Wersja: Nowa wersja. Adres `/exec` zostaje ten sam.
