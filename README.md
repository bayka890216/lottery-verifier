# Lottery verifier 1.1.0 — LOTTERY_DRAW_V1

Manifest болон Base түгжээнд ажилладаг алгоритмын `lottery-draw-v1.mjs` файлын хувилбар ба SHA-256 заавал байна. CLI яг энэ файлын байтыг шалгаж, Base commitment таарвал `algorithmFileVerified: true` гаргана. Алгоритмын хэшгүй эсвэл хуучин Markdown хэштэй manifest-ийг энэ verifier хүлээж авахгүй. Татсан .mjs файлыг Node.js дээр import хийж шууд `draw(input)` дуудаж болно; азтан бодох код өөр npm dependency шаарддаггүй.

Энэ багцад сервертэй ижил азтан сонгох эх код, ажиллуулах жишээ, Base Sepolia CLI verifier бий. Сайт, API, Google нэвтрэлт, wallet болон private key шаардахгүй.

Архивыг хоосон хавтсанд задлаад Node.js 22+ дээр:

```sh
npm ci --ignore-scripts
npm run example
npm test
npm run verify:manifest -- ./manifest.json --lottery ANNOUNCED_LOTTERY_ID
```

Эхний команд хамаарлуудаа суулгана. Дараа нь жишээ, тест интернэтгүй ажиллана. example.json дахь round 42 ба ab… утга нь синтетик жишээ, жинхэнэ drand нотолгоо биш. Хүлээгдэх азтан: Grand → B-2, Small → C-3, A-1. Бодит manifest шалгах сүүлийн команд Base болон drand-д холбогдоно; файлын оронд R2 manifest-ийн бүтэн HTTPS холбоос өгч болно.

Бодит manifest шалгахад `--lottery` заавал оруулна. Manifest дотроос ID хуулж авахын оронд зохион байгуулагчийн зарласан `/verify/<id>` холбоосын ID-г ашиглана. Дахин товлосон бол `--lottery`-д шинэ ID, `--original`-д анхны ID-г өгнө.

CLI зөвхөн Base дээр эцэслэсэн `PUBLISHED` төлөвт албан ёсны ялагчдыг харуулна. `CALCULATED`, `PUBLISHED_PENDING_FINALITY` болон `MISMATCH_PENDING_FINALITY` төлөвт ялагчийн оронд төлөв, тооцоолсон үр дүнгийн хэш гарна.

Анхны түгжээ, round таарсан ч Base-ийн **эцэслэсэн** үр дүнгийн хэш зөрвөл CLI `FINALIZED_RESULT_MISMATCH`, тооцоолсон болон бүртгэсэн хоёр хэш, exit code 1 гаргана. Зөвхөн тусгай шалгалтаар дахин бодсон ялагчдыг харах бол:

```sh
npm run verify:manifest -- ./manifest.json --lottery ANNOUNCED_LOTTERY_ID --incident-review
```

`recomputedWinners` нь шалгалтын тайлан болохоос Base-д баталгаажсан дүн биш. Түгжээ эсвэл round өөрөө зөрсөн бол энэ горим ч ялагч харуулахгүй. Дахин сугалахгүй.

R2 холбоос байхад manifest-ээ татаж хадгалаарай. Локал хуулбараар R2 болон платформын API ашиглахгүй шалгаж болно; бодит тохиролд Base болон drand-д холбогдох шаардлагатай.

## Өөрөө хэрэгжүүлэх дүрэм

1. Ticket бүрийг trim → uppercase болгоно. Зөвшөөрөх тэмдэг A–Z, 0–9, доогуур зураас ба зураас; урт 1–80. Давхардлыг хориглож ASCII өсөхөөр эрэмбэлнэ. Шагналын жагсаалтын дарааллыг өөрчлөхгүй.
2. H(x) нь UTF-8 байтын SHA-256, жижиг үсэгтэй hex. J(x) нь JavaScript JSON.stringify: зай, newline байхгүй, түлхүүрийн дарааллыг хэвээр хадгална. participants = H(J(эрэмбэлсэн ticket массив)). Азтан тооцох commitment = H(J({algorithm,lotteryId,participants,prizes,drandRound})), яг энэ дарааллаар. algorithm = LOTTERY_DRAW_V1. Шагнал бүр {name,quantity}, нэрийн захын зайг авна. Энэ commitment нь Base-д бичсэн **түгжээний** commitment-оос өөр; түгжээ нь мөн горим, хугацаа, drand сүлжээ, round сонгох дүрмийг холбодог (packages/draw-core/protocol.js).
3. nonce = 0. Үлдсэн ticket-ийн тоо n бол algorithm:commitment:randomness:nonce гэсэн текстийг H-ээр хэшилнэ (хооронд нь ганц colon, randomness жижиг hex, nonce аравтын тоо). Хэшийг unsigned big-endian бүхэл тоо v гэж уншина. Оролдлого бүрд nonce нэгээр нэмэгдэнэ. v ≥ floor(2^256/n) × n бол дахин оролдоно. Үгүй бол v mod n индексийн ticket-ийг сонгож массиваас хасна.
4. Зарласан шагнал, тоо ширхгийн дарааллаар үргэлжлүүлнэ. Ялагч бүр {rank,prize,seatCode}; rank тэгээс эхэлнэ, seatCode нь ticketId. resultHash = H(J(ялагчдын массив)).

## Бодит үр дүнг тайлбарлах нь

CLI нь manifest-ийн жагсаалт, шагналаас түгжээг сэргээж, Base Sepolia (84532) дээрх 0x583da2d66887a04a8ca4955ebb2e7ae5532c4f23 contract ба албан ёсны signer-тай тулгана. Сонгогдсон Quicknet round-ийн гарын үсгийг шалгаж, азтаныг тооцно. AWAITING_START / WAITING_BEACON = хараахан үр дүнгүй; CALCULATED = азтан тооцогдсон ч Base-д үр дүн бичигдээгүй; PUBLISHED_PENDING_FINALITY = бичсэн хэш таарсан ч эцэслээгүй; PUBLISHED = Base-ийн finalized блок дээрх тохирол таарсан. `--lottery`-д зохион байгуулагчийн анх зарласан ID-г оруулж шалгана. Дахин товлосон сугалааг анхны ID-тай холбож шалгах бол `--original <анхны-ID>` хэрэглэнэ. Энэ нь худалдсан бүх ticket ирсэн, эсвэл шагнал гардуулсан гэсэн нотолгоо биш.
