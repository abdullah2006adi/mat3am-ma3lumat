# سجل الأصول

كل أصل في اللعبة يُسجَّل هنا قبل استعماله. المقبول: CC0 وCC BY وما يسمح صراحةً بالاستعمال في لعبة منشورة.

## مصنوع في هذا المشروع
| الأصل | كيف صُنع | مكان الاستعمال |
|---|---|---|
| الصور المرجعية الست | ولّدها صاحب المشروع بجيميناي | `references/`، مرجع فقط ولا تظهر في اللعبة |
| الصحون الخمسة، والطاولات، والديكور، ولوحات السؤال، والعدادات، وفوانيس المكتبة والقصر | هندسة مبنية بالكود في `studio/`، وزخارف الصحون خامات مرسومة بالكود | كل المشاهد |
| أغطية القصر الفضية | تدوير مقطع جانبي، ونقشها خامة ارتفاع مرسومة بالكود (`studio/palace_tex.py`) | القصر |
| كتب رفوف المكتبة، والنافورة، وشجر الليمون، والنخيل | هندسة مبنية بالكود (`studio/models_*.py` و`studio/plants.py`) | المكتبة والحديقة والقصر |
| شظايا الصحون | تكسير هندسي ثم محاكاة Chaos | مقاطع الكسر |
| الأباريق والمغرفة وحامل التقديم | هندسة مبنية بالكود في `studio/jug.py` و`studio/food.py` | الصب |
| الصلصة والدبس والعسل | محاكاة في `studio/sauce.py` تُصوَّر في Unreal | `food.mp4` في المسرح والمكتبة والحديقة |
| الأرز والزبيب والبصل والصنوبر والسمسم والتوت الأزرق | مجسمات مبنية بالكود (`studio/food.py`)، وسقوطها محاكاة حبيبات (`studio/grains.py`) | `food.mp4` |
| فطائر الحديقة | هندسة مبنية بالكود، ووجوهها وحوافها من أربع صور مولّدة بجيميناي بحساب صاحب المشروع (`studio/pancake.py`) | `food.mp4` في الحديقة |
| النار والبخار في المطبخ، وماء النافورة | محاكاة مكتوبة بالكود (`studio/ambience.py`) | الأجواء |
| الطباخ الحزين | مقطعان من جيميناي بحساب صاحب المشروع، بدايتهما من صورته المرجعية | `chef_sad.mp4` و`chef_sad_idle.mp4` في كل المشاهد |
| الطباخ الغاضب والمحبط والفخور | المقطعان نفسهما بإيقاع آخر، وتعبير الوجه بأداة LivePortrait على هذا الجهاز (`studio/face.py`) | `chef_angry` و`chef_disappointed` و`chef_proud` و`chef_proud_idle` |
| بخار الطعام | مقطع من جيميناي بحساب صاحب المشروع، بدايته لقطة طبق المسرح من Unreal. أُخذ منه البخار وحده | `food.mp4` في كل المشاهد إلا الحديقة |
| أيقونة اللعبة | صورة ولّدها صاحب المشروع بالذكاء الاصطناعي، وقُلبت أفقياً لتصير علامة الاستفهام عربية (`studio/icon.py`) | `icon-*.png` |
| صورة الرابط حين يُشارك | أيقونة اللعبة نفسها (`studio/icon.py`) | `icon-share.jpg` |
| نغمات الصواب والخطأ والنقاط والإكمال وظهور الأجوبة | رنين الصحون المسجّلة أدناه بعد ضبط طبقته في `studio/sounds.py` | الواجهة |

## برمجيات مضمّنة في اللعبة
| الاسم | الإصدار | الرخصة | الرابط |
|---|---|---|---|
| PixiJS | 8.24.0 | MIT | https://pixijs.com |

## أدوات صُنعت بها أصول ولا تدخل ملفات اللعبة
| الاسم | الإصدار | الرخصة | الرابط | لماذا |
|---|---|---|---|---|
| LivePortrait | الشيفرة 9b294b3d، والأوزان 82a4fa67 | MIT | https://github.com/KwaiVGI/LivePortrait | تعابير وجه الطباخ |

نماذج InsightFace التي تأتي عادة مع LivePortrait رخصتها غير تجارية، فلم تُنزَّل ولم تُستعمل.

## خطوط
| الاسم | المؤلف | الرخصة | الرابط | مكان الاستعمال |
|---|---|---|---|---|
| IBM Plex Sans Arabic (مقتطع، واسمه الداخلي «Suhoon Plate») | © 2017 IBM Corp. | SIL OFL 1.1 | https://github.com/IBM/plex | كتابة الصحون والواجهة |
| Rakkas (مقتطع) | © 2016 Zeynep Akay | SIL OFL 1.1 | https://github.com/zeynepakay/Rakkas | اسم اللعبة، ولوحة المسرح |
| Marhey (مقتطع) | © 2022 The Marhey Project Authors | SIL OFL 1.1 | https://github.com/namelatype/Marhey | لوحة السؤال |
| Aref Ruqaa (مقتطع) | © 2015-2020 The Aref Ruqaa Project Authors | SIL OFL 1.1 | https://github.com/alif-type/aref-ruqaa | لوحة السؤال |
| El Messiri (مقتطع) | © 2015 The El Messiri Project Authors | SIL OFL 1.1 | https://github.com/Gue3bara/El-Messiri | لوحة السؤال |
| Amiri Bold (مقتطع) | © 2010-2022 The Amiri Project Authors | SIL OFL 1.1 | https://github.com/aliftype/amiri | لوحة السؤال في القصر |

نص رخصة كل خط بجانبه في `game/fonts`، ويُنشر معه. اسم «Plex» محجوز في رخصته، ولذلك غُيّر الاسم الداخلي للنسخة المقتطعة.

## مجسمات وخامات
| الاسم | المؤلف | الرخصة | الرابط | مكان الاستعمال |
|---|---|---|---|---|
| Carrot Cake | Greg Zaal وJames Ray Cock، من Poly Haven | CC0 | https://polyhaven.com/a/carrot_cake | حُوّلت إلى كعكة الشوكولاتة في المسرح |
| Theater 02 (HDRI) | Oliksiy Yakovlyev، من Poly Haven | CC0 | https://polyhaven.com/a/theater_02 | انعكاس خافت على الصحون في المسرح |
| Coated Pine | Charlotte Baglioni & Rico Cilliers | CC0 | https://polyhaven.com/a/coated_pine | طاولة المطبخ |
| Wood062 | ambientCG | CC0 | https://ambientcg.com/view?id=Wood062 | ألياف طاولة المطبخ |
| Wood060 | ambientCG | CC0 | https://ambientcg.com/view?id=Wood060 | ألياف خشب المطبخ |
| Rustic Stone Wall | Dimitrios Savva | CC0 | https://polyhaven.com/a/rustic_stone_wall | جدار المطبخ حول الموقد |
| Clay Plaster | Amal Kumar | CC0 | https://polyhaven.com/a/clay_plaster | جدار المطبخ |
| Brass Pan 01 | Rico Cilliers | CC0 | https://polyhaven.com/a/brass_pan_01 | أواني المطبخ المعلقة |
| Brass Pot 01 | Rico Cilliers | CC0 | https://polyhaven.com/a/brass_pot_01 | قدر على رف المطبخ |
| Brass Pot 02 | Rico Cilliers | CC0 | https://polyhaven.com/a/brass_pot_02 | قدر على رف المطبخ |
| Wicker Basket 01 | Kuutti Siitonen | CC0 | https://polyhaven.com/a/wicker_basket_01 | سلة في المطبخ |
| Wooden Bowl 01 | Oliver Harries | CC0 | https://polyhaven.com/a/wooden_bowl_01 | وعاء على رف المطبخ |
| 3DDecember 2021 - Copper Pots and Pans | Jack Kelly | CC BY 4.0 | https://sketchfab.com/3d-models/3ddecember-2021-copper-pots-and-pans-851f78fc9a994cd5a1c392ce28c9e414 | أواني المطبخ النحاسية المعلقة. وُزّعت أوانيه |
| Copper Kettle | 3d-Pauer | CC BY 4.0 | https://sketchfab.com/3d-models/copper-kettle-6d11f7892beb48f9b0b404d1da558ac8 | قدر نحاسي في المطبخ. غُيّر لونه |
| Victorian kettle | pgonarg | CC BY 4.0 | https://sketchfab.com/3d-models/victorian-kettle-0e4d05deac044738a97abe85b8a04df9 | إبريق نحاسي على رف المطبخ |
| Copper coffee pot | Lassi Kaukonen | CC BY 4.0 | https://sketchfab.com/3d-models/copper-coffee-pot-4d4f126e6a0d4988bf2d05027576def1 | دلة نحاسية على رف المطبخ |
| Rustic Fireplace | Loïc Norgeot | CC BY 4.0 | https://sketchfab.com/3d-models/rustic-fireplace-555ad0c9171e4e4191ad7aea96ab44dd | موقد المطبخ. حُذف ما على رفه |
| Assorted Old Pots | Kigha | CC BY 4.0 | https://sketchfab.com/3d-models/assorted-old-pots-7795c6a5fa144bfcb1c33041c71eab00 | جرار المطبخ. وُزّعت جراره |
| Smoked Chicken Leg with Cooked Rice | IcyBarrel | CC BY 4.0 | https://sketchfab.com/3d-models/smoked-chicken-leg-with-cooked-rice-054f34eda0464815b5211d7edc0fa645 | دجاج المجبوس. قُصّت منه قطعة الدجاج وحدها |
| Dark Wood | Dario Barresi & Dimitrios Savva & Rico Cilliers | CC0 | https://polyhaven.com/a/dark_wood | طاولة المكتبة ونوافذ القصر |
| Beige Wall 001 | Dimitrios Savva & Rico Cilliers | CC0 | https://polyhaven.com/a/beige_wall_001 | جدار المكتبة وجدران القصر |
| Brown Leather | Rob Tuytel | CC0 | https://polyhaven.com/a/brown_leather | جلد لوحة السؤال في المكتبة |
| Potted Plant 02 | Rico Cilliers | CC0 | https://polyhaven.com/a/potted_plant_02 | نبات المكتبة |
| Antique old leather book | take_model | CC BY 4.0 | https://sketchfab.com/3d-models/antique-old-leather-book-12d76407cbd047d2a23a86c73e556c9e | كتب على طاولة المكتبة |
| GULAB JAMUN | seirogan | CC BY 4.0 | https://sketchfab.com/3d-models/gulab-jamun-4ba688afe2b84beaa98a3cd7f766a09a | لقيمات المكتبة. أعيد تلوينها |
| Marble005 | ambientCG | CC0 | https://ambientcg.com/view?id=Marble005 | رخام طاولة الحديقة |
| White Sandstone Blocks 02 | Rob Tuytel | CC0 | https://polyhaven.com/a/white_sandstone_blocks_02 | واجهة فناء القصر |
| Sandstone Blocks 08 | Rob Tuytel | CC0 | https://polyhaven.com/a/sandstone_blocks_08 | أقواس الحديقة |
| Patio Tiles | Dario Barresi | CC0 | https://polyhaven.com/a/patio_tiles | أرض الحديقة وأرض المطبخ |
| Plastered Wall | Amal Kumar | CC0 | https://polyhaven.com/a/plastered_wall | جدار الحديقة |
| Planter Pot Clay | Amal Kumar | CC0 | https://polyhaven.com/a/planter_pot_clay | أصيص في الحديقة |
| Fern 02 | Rob Tuytel & Rico Cilliers | CC0 | https://polyhaven.com/a/fern_02 | نبات الحديقة |
| Shrub 01 | Rico Cilliers | CC0 | https://polyhaven.com/a/shrub_01 | شجيرات الحديقة |
| Painted Wooden Bench | Kirill Sannikov | CC0 | https://polyhaven.com/a/painted_wooden_bench | مقعد الحديقة |
| Strawberry | gelmi.com.br | CC BY 4.0 | https://sketchfab.com/3d-models/strawberry-dd6a424807614544835c8cc4529d6f0d | فراولة الحديقة |
| Velour Velvet | colormass & Rico Cilliers | CC0 | https://polyhaven.com/a/velour_velvet | وبر مخمل القصر |
| Cooked prime rib | alban | CC BY 4.0 | https://sketchfab.com/3d-models/cooked-prime-rib-d072bd200267477eba8367ee3a62e686 | لحم المندي في القصر. قُصّ من طبقه وأعيد تلوينه |
| Almond | ScanSource 3D | CC BY 4.0 | https://sketchfab.com/3d-models/almond-fb4f4156a4364a23ae0447446af311c3 | لوز المندي. أعيد تلوينه محمّصاً |
| Cashew | ScanSource 3D | CC BY 4.0 | https://sketchfab.com/3d-models/cashew-886580e057f442de8d662c57e8aab76d | كاجو المندي. أعيد تلوينه محمّصاً |

نُزّلت ولم تُستعمل: Medieval Wood (CC0)، Old Planks 02 (CC0)، Jug 01 (CC0)، Vintage Oil Lamp (CC0)، Chicken's legs (CC BY 4.0)، Book Encyclopedia Set 01 (CC0)، Potted Plant 01 (CC0)، Brass Vase 01 (CC0)، Moroccan Lantern (CC BY 4.0)، 12 Old Books (CC BY 4.0)، Marble001 (CC0)، Tiles019 (CC0)، GlazedTerracotta002 (CC0)، Lemon (CC0)، Quatrefoil Jacquard Fabric (CC0)، Lantern Chandelier 01 (CC0)، Throw Pillows 01 (CC0)، Brass Goblets (CC0)، Prime rib on wood board (CC BY 4.0)، Persian Rug (CC BY 4.0)، و`theater_01` و`music_hall_01` من Poly Haven (CC0).

صفوف المشاهد الأربعة يطبعها `python studio/fetch.py --table`، وما نُزّل ولم يُستعمل لا يدخل اللعبة.

## أصوات
| الاسم | المؤلف | الرخصة | الرابط | مكان الاستعمال |
|---|---|---|---|---|
| Intermission at the Palace Theater | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0642.html | أجواء المسرح |
| Frying pan #2 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0144.html | أزيز الطعام |
| Hot water in mug #1 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1155.html | صوت الصب |
| Large Plate set on Table | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1189.html | استقرار الصحن |
| Sigh by the nose | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1404.html | تنهيدة الطباخ وزفيره |
| Broken Plate #1 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1643.html | التشقق والكسر |
| Broken Plate #2 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1644.html | التشقق والكسر |
| Broken Plate #3 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1645.html | التشقق والكسر |
| Broken Plate #4 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1646.html | التشقق والكسر |
| Broken Plate #7 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1649.html | التشقق والكسر |
| Broken Plate #8 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1650.html | التشقق والكسر |
| Whoosh #3 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1795.html | القلب والانتقال |
| Whoosh #4 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1796.html | القلب والانتقال |
| Whoosh #5 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1797.html | القلب والانتقال |
| Whoosh #6 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1799.html | القلب والانتقال |
| Whoosh #7 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1800.html | القلب والانتقال |
| Move Ceramic Plate on Ceramic Surface | Erbsland-Music، من Freesound | CC0 | https://freesound.org/people/Erbsland-Music/sounds/634155/ | انزلاق الصحون |
| Large Ceramic Plate Hit | Erbsland-Music، من Freesound | CC0 | https://freesound.org/people/Erbsland-Music/sounds/634154/ | رنين الصحون |
| Larger Ceramic Plate Hit | Erbsland-Music، من Freesound | CC0 | https://freesound.org/people/Erbsland-Music/sounds/634153/ | رنين الصحون |
| Hmm Ahh | esperar، من Freesound | CC0 | https://freesound.org/people/esperar/sounds/170781/ | همهمة الطباخ في الغضب والخيبة والرضا |
| Fireplace #5 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s2857.html | أجواء المطبخ: طقطقة الموقد |
| Small Broth in a Pot | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0492.html | أجواء المطبخ: غليان بعيد |
| Pages that turn #2 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1413.html | أجواء المكتبة: تقليب ورق وهواء غرفة |
| Fountain of a Japanese Temple | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0913.html | أجواء الحديقة: النافورة |
| Campaign Morning | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0912.html | أجواء الحديقة: عصافير |
| Birds Waking #3 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0999.html | أجواء الحديقة: عصافير بعيدة |
| Field cricket | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1020.html | أجواء القصر: صراصير ليل |
| Campaign at Night #4 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1880.html | أجواء القصر |
| Campaign at night #1 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0110.html | أجواء القصر: هواء الليل |
| Raw rice poured into a saucepan | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0201.html | صب الأرز في المطبخ والقصر |
| Cold water in mug #1 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s1156.html | صب الدبس والعسل |
| Aluminum lid 20 cm | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0379.html | رفع الغطاء ووضعه في القصر |
| Bronze bell #1 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s2703.html | رنين الغطاء |
| Casserole #2 | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s2957.html | رنين الغطاء |
| Cloth | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0013.html | انزلاق على المخمل، ونزول الطعام |
| Tombstone: Opening | Joseph Sardin، من BigSoundBank | CC0 | https://bigsoundbank.com/sound-s0580.html | انزلاق على الرخام |
| Interface Sounds (الملف click_002) | Kenney | CC0 | https://opengameart.org/content/interface-sounds | نقرة الأزرار |

رُفض: «Broken Porcelain Plates» من OpenGameArt، لأن رخصته GPL 3.0.
