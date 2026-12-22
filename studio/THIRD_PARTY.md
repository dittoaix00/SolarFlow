# SolarFlow Studio • บัญชีส่วนประกอบภายนอก

ตรวจจากไฟล์ที่ติดตั้งในโฟลเดอร์ studio บน Windows x64 วันที่ 21 ธันวาคม 2569 รวมแพ็กเกจทดสอบและเครื่องมือสร้างแอปที่พบในเครื่อง รายการนี้ยังไม่ยืนยันสิทธิแจกจ่ายเชิงพาณิชย์ของชุดติดตั้งปลายทาง

## ประเด็นตรวจสอบก่อนส่งมอบ

- ตรวจไฟล์ที่จะแจกจริงอีกครั้ง รวมใบอนุญาต ลิขสิทธิ์ และ NOTICE ของแพ็กเกจและไลบรารีที่พ่วงมาด้วย ท้ายเอกสารมีข้อความจากไลบรารีหน้าเว็บและฟอนต์ตามไฟล์ที่ติดตั้ง
- Shapely พ่วง GEOS 3.14.1 ซึ่งไฟล์ LICENSE_GEOS ระบุ LGPLv2.1 และ OpenCV พ่วง opencv_videoio_ffmpeg510_64.dll ซึ่งไฟล์ cv2/LICENSE-3RD-PARTY.txt ระบุ LGPL 2.1 สำหรับ FFmpeg ให้ตรวจเงื่อนไขการส่งมอบซอร์สและการเปลี่ยนไลบรารีของไบนารีจริง แม้แอปจะอ่านเพียงภาพนิ่ง
- Rasterio พ่วง GDAL 3.12.2 กับ DLL หลายตัว รวมถึง GEOS, SpatiaLite และ libiconv ยังไม่ได้ยืนยันเวอร์ชันและสิทธิของ DLL ทุกตัว เก็บรายการไฟล์ด้านล่างไว้ตรวจเทียบกับผู้จัดทำ wheel
- NumPy และ SciPy ระบุ OpenBLAS, LAPACK และ GCC runtime ภายใต้ GPL-3.0-or-later WITH GCC-exception-3.1 ในแฟ้ม LICENSE.txt ให้ตรวจขอบเขตข้อยกเว้นตามไบนารีที่นำไปใช้
- PyPDFium2 พ่วง PDFium 159.0.8149.0@sourcebuild-toolchained ให้รวมชุด BUILD_LICENSES และเอกสารของไลบรารีที่เกี่ยวข้อง รวมทั้งตรวจ HDF5 ของ h5py และ PROJ 9.8.1 ของ pyproj พร้อมข้อมูลระบบพิกัดแยกต่างหาก
- certifi ระบุ MPL-2.0 ให้ตรวจรายการไฟล์ที่แจกและไฟล์ที่แก้ไข ส่วน openpyxl และ et_xmlfile ประกาศ MIT ใน metadata แต่ไม่พบไฟล์ LICENSE ในรายการ wheel ที่ตรวจ ต้องรวบรวมข้อความจากต้นทางหากนำไปแจก
- CPython 3.13.14 และ Microsoft Edge อาศัยการติดตั้งของเครื่องนี้ ตรวจสิทธิแยกหากรวมตัวติดตั้ง Python, Edge หรือส่วนประกอบ Microsoft อื่น อย่าคัดลอกโปรไฟล์ Edge, โครงการของผู้ใช้ หรือฐานข้อมูลจริงไปกับชุดติดตั้ง

## หน้าเว็บและเครื่องมือ

| แพ็กเกจ | รุ่น | ใบอนุญาต | การใช้ |
|---|---|---|---|
| three | 0.188.0 | MIT | มุมมองสามมิติและ OrbitControls |
| lucide | 1.94.0 | ISC | ไอคอน รวม Feather บางรายการตาม MIT |
| @fontsource-variable/manrope | 5.3.2 | OFL-1.1 | ฟอนต์ Manrope WOFF2 |
| @fontsource-variable/noto-sans-thai | 5.3.1 | OFL-1.1 | ฟอนต์ Noto Sans Thai WOFF2 |
| esbuild | 0.28.2 | MIT | สร้าง bundle |
| @esbuild/win32-x64 | 0.28.2 | MIT | ตัวสร้าง bundle บน Windows |
| playwright-core | 1.66.1 | Apache-2.0 | ทดสอบเบราว์เซอร์ |

ตรวจรุ่น npm จาก package-lock.json เฉพาะแพ็กเกจที่ติดตั้งบนระบบนี้ มีไฟล์ WOFF2 ใน public จำนวน 9 ไฟล์ รักษาข้อความ OFL และลิขสิทธิ์ของทั้งสองตระกูล ตรวจชื่อสงวนก่อนแก้ฟอนต์

## Python ใน .venv จำนวน 51 แพ็กเกจ

ตรวจจาก importlib.metadata และไฟล์ใบอนุญาตของ wheel รายการรวม dependency ทางอ้อมและแพ็กเกจสำหรับ QA ให้ตรวจเฉพาะชุดแจกจริงอีกครั้งก่อนเผยแพร่

| แพ็กเกจ | รุ่น | ใบอนุญาตหลักหรือคำประกาศใน metadata |
|---|---|---|
| affine | 3.0.1 | BSD-3-Clause |
| annotated-doc | 0.0.7 | MIT |
| annotated-types | 0.8.0 | MIT |
| anyio | 4.16.0 | MIT |
| attrs | 26.1.0 | MIT |
| certifi | 2026.11.20 | MPL-2.0 |
| charset-normalizer | 3.5.3 | MIT |
| click | 8.5.1 | BSD-3-Clause |
| colorama | 0.4.6 | BSD-3-Clause |
| defusedxml | 0.7.1 | PSFL |
| et_xmlfile | 2.0.0 | MIT |
| ezdxf | 1.4.5 | MIT |
| fastapi | 0.168.4 | MIT |
| fonttools | 4.69.1 | MIT |
| h11 | 0.16.0 | MIT |
| h5py | 3.16.0 | BSD-3-Clause |
| httpcore | 1.0.9 | BSD-3-Clause |
| httpx | 0.29.0 | BSD-3-Clause |
| idna | 3.22 | BSD-3-Clause |
| iniconfig | 2.3.1 | MIT |
| laspy | 2.7.0 | BSD-2-Clause |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 |
| opencv-python-headless | 5.1.0.95 | MIT (Python package), Apache-2.0 (OpenCV), bundled notices |
| openpyxl | 3.1.5 | MIT |
| opentelemetry-api | 1.46.2 | Apache-2.0 |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause |
| pandas | 3.1.2 | BSD-3-Clause |
| pillow | 13.0.0 | MIT-CMU |
| pluggy | 1.7.0 | MIT |
| pvlib | 0.16.2 | BSD-3-Clause |
| pydantic | 2.14.4 | MIT |
| pydantic_core | 2.50.5 | MIT |
| Pygments | 2.21.0 | BSD-2-Clause |
| pyparsing | 3.3.4 | MIT |
| pypdfium2 | 5.15.2 | BSD-3-Clause, Apache-2.0, dependency licenses |
| pyproj | 3.8.0 | MIT |
| pyshp | 3.2.0 | MIT |
| pytest | 9.2.0 | MIT |
| python-dateutil | 4.0.0 | BSD-3-Clause |
| python-multipart | 0.0.37 | Apache-2.0 |
| pytz | 2026.6 | MIT |
| rasterio | 1.5.2 | BSD-3-Clause |
| requests | 2.34.2 | Apache-2.0 |
| scipy | 1.18.1 | BSD-3-Clause + bundled notices |
| shapely | 2.2.0 | BSD-3-Clause |
| starlette | 1.11.2 | BSD-3-Clause |
| typing-inspection | 0.4.5 | MIT |
| typing_extensions | 4.16.0 | PSF-2.0 |
| tzdata | 2026.6 | Apache-2.0 |
| urllib3 | 2.8.1 | MIT |
| uvicorn | 0.58.0 | BSD-3-Clause |

## ไฟล์ DLL ที่พ่วงกับ rasterio.libs

ยังไม่ได้ตรวจสิทธิรายไฟล์

- freexl-1-f984fed45cb40bcf96e583a5d17e3e9f.dll
- gdal-ca23e679e52f19649323f953f4a92966.dll
- geos-353ca83806e765757ee1ac85230fad94.dll
- geos_c-ee1211e77d58bd95402e455720af8ce9.dll
- geotiff-5e33421f0ae45bc20fe26c869841819c.dll
- gif-1107c2c29ae9bc2dab88f8650eedf346.dll
- hdf5-90d65e8c6734fd05e7f71019aea56e63.dll
- hdf5_hl-0f04f4391d2304f0c3baecb4b64cc3c7.dll
- iconv-2-ebb8d125e8964d978f001ad727bb1f6a.dll
- jpeg62-f01e7c07b88707d3293da417a2270e8d.dll
- json-c-69add94c2356636200f46910429b496e.dll
- Lerc-bd596e02be0e2a4d97970986d405b306.dll
- libcrypto-3-x64-2afd3870ac1ca9227daaf71022d519dd.dll
- libcurl-59fd99b636208c0efd91cad8b4cf028c.dll
- libexpat-533441caabb6e8e810f3c428aac8662a.dll
- liblzma-493fcad0ab8b3babd9c41dbd94a1afe5.dll
- libpng16-644a70bf72a6c164e16c88d6a0c64f5b.dll
- libpq-95c240938b5ffe9f0191160d951f9302.dll
- libsharpyuv-39f8caaabd4dd845629ed7064c22149b.dll
- libssl-3-x64-cdfaf2036db9847e1470a7adabf3576a.dll
- libwebp-c62a0ecd823a4ac55d020b1e5b4e214d.dll
- libxml2-ee3a45b6842891635a7194ed3bf4439b.dll
- minizip-a17a1f1144c99133fb8ac04c5fc0d727.dll
- msvcp140-a4c2229bdc2a2a630acdc095b4d86008.dll
- netcdf-80fff5a18c54bb9f3a649624658cc0ae.dll
- openjp2-c1951c6e297b4dfbc1ecfed46df803af.dll
- pcre2-8-4250f3875b7c8017370f480e5933b922.dll
- proj_9-d142a65602e419d49589809f8c96ed95.dll
- qhull_r-9dfe5950fe3ffbeff1f83f37ef8a3b6a.dll
- spatialite-462100c3ae387a5046878044decbecb9.dll
- sqlite3-a95e23ad82678982e28e9780f07ae1f7.dll
- szip-237b7e7db63858546dc0b6d1d1113e6c.dll
- tiff-ab336932b464eb213b8c0ba892721190.dll
- tinyxml2-b1394948d9bf11d7822da2aabdf5ab40.dll
- zlib1-63e59a7591925180e9af63ff1cf293fb.dll
- zstd-2363c320dd62f9f202293b4b1406aac1.dll

## ข้อความอนุญาตจากชุดหน้าเว็บ

### three

```text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### lucide

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### @fontsource-variable/manrope

```text
Copyright 2019 The Manrope Project Authors (https://github.com/googlefonts/manrope)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

### @fontsource-variable/noto-sans-thai

```text
Copyright 2022 The Noto Project Authors (https://github.com/notofonts/thai)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
