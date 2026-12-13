# FANVAULT • ESP32-CAM pe Windows

## Pe calculatorul actual

Pentru actualizarea unui mediu existent, oprește serviciul camerei, rulează `.\.venv\Scripts\python.exe -m pip install -r hardware\requirements.txt` din rădăcina proiectului pentru a instala ZXing și repornește serviciul cu `Start-Camera.cmd`. Nu e necesară reprogramarea plăcii pentru această actualizare.

Mediul Python și configurația locală sunt pregătite. Folosește copia din `$HOME\.fanvault\FanVault` pentru încărcare. Fișierele din depozit sunt șabloane. Cele două tokenuri generate sunt diferite. Păstrează configurația locală privată.

1. Verifică modelul scris pe placă și schema producătorului. Exemplul din `pins.h` corespunde AI Thinker ESP32-CAM din Arduino ESP32 3.3.12. Verifică semnalele camerei, PSRAM și modelul înainte de alimentare. Pentru altă placă adaptează `pins.h` din copia locală și selectează profilul corespunzător în Arduino IDE.
2. Cu placa deconectată, fixează panglica camerei și folosește un programator USB compatibil, de exemplu ESP32-CAM-MB pentru AI Thinker. Folosește cablu de date. Pentru adaptor serial separat urmează schema plăcii, cu logică UART de 3,3 V și masă comună. La AI Thinker cu pornire manuală, GPIO0 la GND în timpul resetării intră în modul de scriere. După încărcare scoate legătura GPIO0–GND și resetează placa.
3. Completează WIFI_NAME și WIFI_PASSWORD în fișierul local deschis mai jos. Folosește o rețea privată de 2,4 GHz accesibilă de pe PC. Lasă CAMERA_TOKEN neschimbat. Nu folosi port forwarding. Legătura locală cu placa folosește HTTP și token Bearer în clar, deci folosește o rețea de test izolată. Nu folosi rețeaua publicului.

```powershell
Set-Location "$HOME\Desktop\fanvault"
notepad.exe "$HOME\.fanvault\FanVault\config.h"
$cli = "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
& $cli board list
& $cli compile --jobs 3 --fqbn esp32:esp32:esp32cam "$HOME\.fanvault\FanVault"
$port = Read-Host "Portul COM al placii confirmat prin deconectare si reconectare"
& $cli upload -p $port --fqbn esp32:esp32:esp32cam "$HOME\.fanvault\FanVault"
& $cli monitor -p $port --config baudrate=115200
```

4. După încărcare, scoate legătura GPIO0–GND dacă ai folosit-o, resetează placa și urmărește monitorul la 115200 baud. Mesajul `FANVAULT camera=ready IP=...` se repetă la 10 secunde. Dacă apare `camera=failed`, verifică eroarea de inițializare de la pornire și schema plăcii. Dacă apare `Waiting for Wi-Fi`, verifică rețeaua și parola din config.h și reîncarcă sketch-ul după orice modificare. Închide monitorul cu Ctrl+C.
5. În prima fereastră PowerShell pornește aplicația. Dacă rulează deja cu setările hardware, lansatorul o reutilizează.

```powershell
Set-Location "$HOME\Desktop\fanvault"
.\Start-FanVault.cmd
```

În altă fereastră pornește serviciul cu `Connect-Camera.cmd` și scrie IP-ul afișat de placă, fără http sau port. Adresa este salvată în `$HOME\.fanvault\bridge.json` după ce camera confirmă că este pregătită. Lasă ambele ferestre deschise. La pornirile următoare poți folosi `Start-Camera.cmd` dacă adresa a rămas aceeași.

```powershell
Set-Location "$HOME\Desktop\fanvault"
.\Connect-Camera.cmd
```

## Demonstrație

- Intră pe PC cu un cont administrator, moderator sau organizator la [Hardware Settings](http://127.0.0.1:5173/admin/hardware). Deschide **Open demonstration**. Apasă **Test connection**, apoi **Capture photo**. Un rezultat recent arată momentul ultimei comunicări. Adresa apare după primul răspuns al serviciului. Dacă ai schimbat configurația repornește serviciul.
- Pe telefon, folosește `Connect-Android.cmd` cu APK-ul instalat și USB autorizat. Încarcă o fotografie nouă a desenului într-o campanie deschisă. După confirmare alege **Hackathon demo · Authorize camera check**. Codul este disponibil și în My Gifts → detaliile creației.
- Pe PC apasă **Start QR scanning**. Arată camerei codul de verificare a creației. La mesajul de plasare a desenului, așază desenul în lumină difuză, ocupând cât mai mult din cadru. Verifică previzualizarea. Apasă **Start object verification** și păstrează desenul nemișcat până la rezultat. Raportul rămâne accesibil din My Gifts.
- Pentru testul negativ trimite o creație nouă cu o fotografie originală diferită și prezintă un alt desen la captură. Urmărește rezultatul real și marcarea pentru verificare. Un QR consumat nu mai poate începe o sesiune. Sesiunile expiră după cinci minute. Folosește **Stop camera session** pentru a elibera o verificare neterminată. Un conflict la salvare necesită verificarea înregistrărilor de către personal.
- În `.env.local`, HARDWARE_DEMO=true activează aprobarea accelerată exclusiv pe Worker-ul local de dezvoltare. Aceasta nu modifică permisele, compartimentele sau livrările. Pentru fluxul obișnuit setează false și repornește serverul. Sunt necesare aprobarea, selecția, biletul verificat, inspecția și permisul activ. Captura se face la punctul de verificare asistată. Consumă permisul și înregistrează depunerea pentru decizia personalului. Nu acționează ușa și nu confirmă închiderea ei.

## Instalare nouă

Folosește Node 26, Python 3.12 și Arduino IDE 2 cu pachetul esp32 de la Espressif 3.3.12. Configurează aplicația Base44 locală conform README din rădăcină. Pe un sistem nou rulează o singură dată comenzile de mai jos, apoi urmează pașii de mai sus. O configurație existentă este păstrată. Dacă ai fișiere personalizate, verifică modificările de firmware înainte de a copia actualizări.

```powershell
Set-Location "$HOME\Desktop\fanvault"
npm.cmd ci
& "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe" -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r hardware\requirements.txt
.\.venv\Scripts\python.exe hardware\setup.py
```

## Protocol și verificări

Un singur serviciu local per dispozitiv cere comenzi semnate prin POST la `/api/public-routes/camera`. Fiecare cerere folosește HMAC-SHA256 peste dispozitiv, timp și corp. Ceasul PC-ului trebuie să fie sincronizat la 30 de secunde. HTTP 401 indică token, dispozitiv, semnătură sau oră incorectă. HARDWARE_DEVICE și HARDWARE_BRIDGE_TOKEN din setările serverului trebuie să corespundă câmpurilor device și bridge_token. Pentru un mediu găzduit separat folosește HTTPS și secrete distincte, după aprobarea publicării. Serverul nu contactează rețeaua privată. Nu instala chei AI pe placă.

Serviciul verifică răspunsul JPEG și identificatorul cererii, apoi descarcă originalul prin URL temporar pentru comparație. Procesul separat vision.py primește imaginile prin fluxuri locale. Captura și vizualizarea JPEG comprimate sunt stocate în înregistrarea protejată ArtworkQR. Câmpul state marchează consumarea codului. CameraSession păstrează comanda, operatorul și starea. O decizie vizuală nu stabilește identitatea fizică sau siguranța.

```powershell
.\.venv\Scripts\python.exe hardware\calibrate.py
.\.venv\Scripts\python.exe hardware\test_bridge.py
.\.venv\Scripts\python.exe hardware\test_qr.py
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Calibrarea preliminară folosește fotografiile astronaut, coffee și chelsea din scikit-image plus două desene sintetice. Perechile transformate au avut 509–762 corespondențe geometrice, cele diferite 4–5. Pentru nepotrivire am ales cel mult 15 potriviri și cel mult 5 confirmări geometrice, distanță pHash de minimum 24 și minimum 300 trăsături în fiecare imagine. Perechile ambigue ajung la personal. Indicatoarele nu sunt probabilități. Testul protocolului simulează răspunsurile HTTP ale camerei și include un cadru repetat respins intenționat.

Înainte de utilizare pe teren, repetă calibrarea pe fotografii reale ale acelorași desene și ale unor desene similare, inclusiv în lumină slabă, la distanțe, rotații și unghiuri diferite. Verifică fizic focalizarea, citirea de pe telefon, timpii de captură, deconectarea și oprirea sesiunii. Testele locale nu validează electronica, tranzacțiile între mai multe entități în cloud sau montajul.
