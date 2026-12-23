# SolarFlow

[นำเข้าโฉนดและคำนวณสด](https://dittoaix00.github.io/SolarFlow/live.html) · [เปิดเดโมออนไลน์](https://dittoaix00.github.io/SolarFlow/) · [ดู 3 ผังเดิม](https://dittoaix00.github.io/SolarFlow/viewer.html) · [ผลตรวจสอบและสมมติฐาน](studio/OPTIMIZER-VALIDATION.md)

เดโมภาษาไทยสำหรับเปรียบเทียบผังโซลาร์ฟาร์มบนแปลงสมมติ 16.40 ไร่ ดูแนวสายไฟ แสงและเงารายฤดู และผลทางการเงินเบื้องต้น

**GitHub Pages** แสดงผลที่จำลองไว้ล่วงหน้า 11,152 แบบ ผ่านเกณฑ์ผัง 8,327 แบบ เปิดดูรายละเอียดผังเด่นและฐาน 19 ผัง เลือกเป้าหมายหรือกดเปรียบเทียบเพื่อสลับผัง กด 3D แล้วเลื่อนเวลา 06:00–18:00 ข้อมูลตัวอย่างไม่ใช่คำแนะนำลงทุนหรือแบบก่อสร้าง

**Optimizer บนเว็บ** เปิด live.html แล้วกด “นำเข้าโฉนด” เลือกไฟล์แปลงเดียว บน JPG, PNG หรือ PDF ให้แตะมุมแปลงตามลำดับ ใส่ไร่ งาน ตารางวา และตั้งทิศเหนือ การปรับสเกลตามเนื้อที่ไม่ได้แก้ภาพบิดจากมุมกล้อง ใช้ KML/KMZ/GeoJSON สำหรับพิกัดจริง หรือ CSV หัว x,y หน่วยเมตร กรอกพิกัดเองหากไฟล์ไม่มีพิกัดภูมิศาสตร์ นำเข้า PVGIS TMY JSON ตรงพิกัด หรือเลือกใช้อากาศตัวอย่างสำหรับสาธิตเท่านั้น กด “ใช้ค่า” แล้วเลือก Find Optimal Layout เพื่อค้นหาใหม่

เว็บโหลด Pyodide 0.29.3 และแพ็กเกจจาก jsDelivr ครั้งแรกอาจใช้เวลาหลายนาที เครื่องต้องรองรับ WebAssembly และ Web Workers ประมวลผลไฟล์ในเบราว์เซอร์ ไม่อัปโหลดโฉนด รีโหลดแล้วต้องนำเข้าข้อมูลใหม่ หากใช้มือถือให้เริ่มจากกริดขนาดเล็ก ลดจำนวนระบบและช่วงค้นหาใน “ขอบเขตค้นหา” มีปุ่มยกเลิกระหว่างทำงาน เวอร์ชันเว็บใช้ไลบรารีงานตัวเลขบางรุ่นต่างจากเครื่อง Windows ให้ตรวจผลละเอียดซ้ำก่อนใช้งานจริง

**Optimizer บนเครื่อง** สำหรับแก้สมมติฐาน นำเข้าแปลงและข้อมูลอากาศ และค้นหาผังใหม่ ใช้ Python ในเครื่องและเบราว์เซอร์ที่รองรับ WebGL 2 หน้าเว็บ build ไว้แล้ว

```powershell
cd studio
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -B opt_server.py
```

เปิด http://127.0.0.1:8768/ หรือหลังติดตั้งแล้วใช้ Open-SolarFlow-Optimizer.cmd บน Windows หากต้องการนำเสนอแบบไฟล์เดียว เปิด SolarFlow-Time.html ได้โดยตรง

## พัฒนาและตรวจสอบ

รันจาก studio โดยติดตั้ง Node.js และใช้ Python จาก virtual environment

```powershell
npm ci
.venv\Scripts\python.exe -B -m unittest discover -p "test_opt*.py"
node demo/build-optimizer.cjs
.venv\Scripts\python.exe -B build_pages.py
node build_pages.cjs
.venv\Scripts\python.exe -B build_browser.py
node build_live.cjs
```

เผยแพร่จากโฟลเดอร์ docs บน main เท่านั้น ใช้ข้อมูลอากาศตัวอย่าง PVGIS ERA5 ตาม [บันทึกโมเดล](studio/opt_sun.md) ห้ามใส่เอกสาร พิกัด หรือข้อมูลลูกค้าจริงลงในรีโปสาธารณะนี้
