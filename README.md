# Bashara Mperformance — საიტი (HTML/CSS/JS)

საიტი სტატიკურია: გახსენით `index.html` ბრაუზერში ან ატვირთეთ საქაღალდე ნებისმიერ ჰოსტინგზე. სერვერი და ბაზა არ სჭირდება.

**ადმინი (ლოკალური დემო):** `/admin/` — პაროლის გარეშე (`REQUIRE_AUTH: false`). რედაქტირებადი კონტენტი: `data/content.json` + `localStorage` (`bashara_content_v1`) + IndexedDB მედია. Backend-ის დასაკავშირებლად იხილე `BACKEND.md` და გადართე `ADAPTER` / `REQUIRE_AUTH` `config.js`-ში.

### ადმინ ტაბები
| ტაბი | რას მართავს |
|---|---|
| ფასები / სერვისები | Stage 1, xHP და სხვა ფასიანი რიგები |
| სერვისის სექციები | გაერთიანებული ტაბი: მთავარი გვერდის ბარათები (სახელი, მოკლე აღწერა, **ბულეტები**) + გზამკვლევის ხე (ქვეკატეგორიები 04.1…); drag ⋮⋮; რედაქტირება drawer-ში |
| პრესეტები | სექციების/ქვეკატეგორიების/ძრავების/შასის მზა სიები + `subtitle_chips` / `subcategory_chips` (`presets` in content.json) |
| მანუალები / გზამკვლევი | გზამკვლევები (ძრავა/თაობა/ნაბიჯები/გაფრთხილებები) |
| ინფორმაცია / სიახლეები | პოსტები (rich text) |
| შესრულებული სამუშაოები | პროექტები / მანქანები — **მხოლოდ სურათები** (`images[]` + `cover`); ვიდეო ამ სექციაში აღარ არის |

დემო რედაქტირება რჩება ბრაუზერში; seed ფაილია `data/content.json`.

საიტი რამდენიმე გვერდიანია:

| გვერდი | ფაილი |
|---|---|
| მთავარი | `index.html` |
| სერვისები და სტეიჯები | `services.html` |
| შედეგები | `results.html` |
| გზამკვლევი | `guide.html` (`?gen=F&engine=N55`, `?guide=<id>`) |
| ჯავშანი და კონტაქტი | `contact.html` |

## ფაილები

| ფაილი | რა არის |
|---|---|
| `index.html` | მთავარი გვერდი |
| `styles.css` | დიზაინი (ფერები, შრიფტები, მობილური ვერსია) |
| `main.js` | მენიუ, ჯავშნის ფორმა → WhatsApp |
| `data/content.json` | services, projects, media, categories, guides, posts, presets |

### `presets` (content.json)
- `sections[]` — `{id, title, subcategories[], subtitle_chips[], subcategory_chips?}`
- `subtitle_chips` — მოკლე აღწერა მთავარი სექციის ბარათზე; `subcategory_chips[title]` — ქვეკატეგორიის საკუთარი ჩიპები (მშობლის ჩიპებს არ იღებს)
- `engines[]`, `engines_by_gen` (E/F/G), `chassis_by_gen` (E/F/G)
- ადმინში კატეგორიების/მანუალების სტრუქტურული ველები ივსება მხოლოდ ამ სიებიდან (ტექსტის ხელით აკრეფის გარეშე).
- კატეგორიების რიგი: `01 ძრავის ტიუნინგი` → `02 გადაცემათა ტიუნინგი` → `03 BMW კოდირება` → `04 BMW სერვისი` → `04.1 გაგრილების სისტემა`
| `config.js` | `ADAPTER` გადართვა (`local` / `remote`) |
| `js/data-adapter.js` | ერთი API ადმინისა და საჯარო საიტისთვის |
| `js/public-content.js` | სერვისები / შედეგები |
| `js/guide-content.js` | გზამკვლევის ფილტრები და დეტალი |
| `admin/` | ადმინ პანელი (noindex) |
| `models.js` | ჯავშნის ფორმის BMW მოდელების ჩამონათვალი |
| `assets/` | ლოგო, შრიფტები, ფოტოები |

---

## English (short)

Static multi-page Georgian site for Bashara Mperformance. Content is driven by `data/content.json` through `js/data-adapter.js` (`ADAPTER: local|remote`). Local admin at `/admin/` needs no password; edits live in `localStorage` + IndexedDB. Guide page lists coolant-bleeding manuals with generation/engine/category filters and shareable query URLs. See `BACKEND.md` for the remote schema (`categories`, `guides`, `posts` included).

## როგორ დავამატოთ ახალი მანქანა „შედეგებში"

1. ფოტო (სასურველია ჰორიზონტალური, 1200×800-დან, JPG ან WebP) ჩააგდეთ საქაღალდეში `assets/img/results/` (თუ საქაღალდე არ არის, შექმენით).
2. გახსენით `results.js` ნებისმიერ ტექსტურ რედაქტორში.
3. `window.BASHARA_RESULTS = [ ... ]` სიაში დაამატეთ ახალი ბლოკი (ზედა ჩანაწერი საიტზე პირველი გამოჩნდება):

```js
{
  model: "BMW M3",            // მოდელის სახელი
  chassis: "F80",             // შასი
  series: "F",                // "F" ან "G" (ფილტრისთვის)
  engine: "S55",              // ძრავის კოდი
  stage: 2,                   // 1, 2 ან 3 (ფილტრისთვის)
  work: ["Stage 2 ძრავი", "xHP გადაცემათა კოლოფი"], // შესრულებული სამუშაო
  hpStock: null,              // ცხ.ძ. სტოკში — რიცხვი, მაგ. 431
  hpTuned: null,              // ცხ.ძ. ტიუნინგის შემდეგ — რეალური გაზომვა
  t0_100: null,                // 0-100 კმ/სთ, მაგ. "4.1 წმ"
  t100_200: null,              // 100-200 კმ/სთ
  quarterMile: null,           // 1/4 მილი
  photo: "assets/img/results/m3-f80.jpg", // ფოტოს გზა ან null
  verified: true              // true = „Bashara-ს სამუშაო" ნიშანი
},
```

4. შეინახეთ ფაილი და განაახლეთ გვერდი.

**მნიშვნელოვანი:**
- ჩაწერეთ მხოლოდ რეალური, გაზომილი მონაცემები (დინო-სტენდი, Dragy და ა.შ.). თუ რომელიმე მაჩვენებელი არ გაქვთ, დატოვეთ `null` — საიტზე გამოჩნდება „—".
- სანამ ბარათს რიცხვები არ აქვს, მასზე ჩანს ნიშანი „დიზაინის კონცეპტი / შეივსება კლიენტის მასალით". პირველივე რეალური რიცხვის ჩაწერისას ნიშანი ქრება.
- ბლოკებს შორის მძიმე (`,`) არ დაგავიწყდეთ.
- ახლანდელი ჩანაწერები (X5 M F85-ის გარდა) მაგალითებია ჯავშნის სიის მოდელებიდან — შეცვალეთ ან წაშალეთ რეალური სამუშაოებით.

## ჯავშნის ფორმა

ფორმა სერვერზე არაფერს აგზავნის: ღილაკი „🚀 გაგზავნე მოთხოვნა!" ხსნის WhatsApp-ს ნომერზე **+995 571 08 99 88** შევსებული ტექსტით. ნომრის შესაცვლელად `main.js`-ში მოძებნეთ `995571089988`.

მოდელების სიის შესაცვლელად დაარედაქტირეთ `models.js`.
