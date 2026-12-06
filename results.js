/*
  Bashara Mperformance — შედეგების მონაცემები
  ახალი ავტომობილის დასამატებლად დააკოპირე ერთი ობიექტი { ... } და შეცვალე ველები.
  რიცხვები ჩაწერე მხოლოდ რეალური გაზომვის (დინო / ლოგი) შემდეგ. ცარიელი ველი (null) საიტზე გამოჩნდება როგორც „—".

  ველები:
    model        – მოდელი, მაგ. "BMW X5 M"
    chassis      – ძარის კოდი, მაგ. "F85"
    series       – "E", "F" ან "G" (ფილტრისთვის)
    engine       – ძრავის კოდი, მაგ. "S63"
    stage        – ძრავის სტეიჯი: 1, 2, 3 ან null
    work         – შესრულებული სამუშაოები (სია), მაგ. ["Stage 1 ძრავი", "Stage 3 xHP გადაცემათა კოლოფი"]
    hpStock      – ცხენის ძალა სტოკში (რიცხვი) ან null
    hpTuned      – ცხენის ძალა ტიუნინგის შემდეგ (რიცხვი) ან null
    t0_100       – 0-100 კმ/სთ, წამებში (მაგ. 3.6) ან null
    t100_200     – 100-200 კმ/სთ, წამებში ან null
    quarterMile  – 1/4 მილი, წამებში ან null
    photo        – ფოტოს ფაილი assets/img/ საქაღალდეში (მაგ. "assets/img/x5m-f85.jpg") ან null
    verified     – true, თუ ეს Bashara-ს რეალური სამუშაოა; false — მაგალითის ბარათი
*/
window.BASHARA_RESULTS = [
  { model: "BMW X5 M", chassis: "F85", series: "F", engine: "S63", stage: 1,
    work: ["Stage 1 ძრავი", "Stage 3 xHP გადაცემათა კოლოფი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: true },
  { model: "BMW M3", chassis: "F80", series: "F", engine: "S55", stage: 1, work: ["Stage 1 ძრავი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW M4", chassis: "G82", series: "G", engine: "S58", stage: 1, work: ["Stage 1 ძრავი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW M340i", chassis: "G20", series: "G", engine: "B58", stage: 2, work: ["Stage 2 ძრავი", "xHP გადაცემათა კოლოფი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW 335i", chassis: "F30", series: "F", engine: "N55", stage: 2, work: ["Stage 2 ძრავი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW M5", chassis: "F90", series: "F", engine: "S63", stage: 1, work: ["Stage 1 ძრავი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW X3 M40i", chassis: "G01", series: "G", engine: "B58", stage: 1, work: ["Stage 1 ძრავი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false },
  { model: "BMW M2 Competition", chassis: "F87", series: "F", engine: "S55", stage: 3, work: ["Stage 3 ძრავი", "xHP გადაცემათა კოლოფი"],
    hpStock: null, hpTuned: null, t0_100: null, t100_200: null, quarterMile: null, photo: null, verified: false }
];
