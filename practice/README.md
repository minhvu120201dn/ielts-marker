Put each practice test in its own folder here, for example `practice/book-1-test2/`.
The site lists them on the "Practice tests" page and serves them at /practice/<folder>/.

Everything in this folder except this README is git-ignored: book content is copyrighted
and must stay on your computer.

## What a test folder holds

- `index.html`: the test's data plus the site's own engine and styles:

  ```html
  <!DOCTYPE html>
  <html lang="en">
  <head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Book 1, Test 2</title>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/test.css">
  </head>
  <body>
  <script>const TEST = { "id": "book-1-t2", "name": "Book 1, Test 2", ... }</script>
  <script src="/common.js"></script>
  <script src="/test.js"></script>
  </body>
  </html>
  ```

- `cover.jpg` (optional, 3:4), `audio/`, and any images the data refers to.

`name` is "book, test": tests that share the part before the last comma are grouped under one book.
Progress is saved in the browser under `ielts-` + `id` (Speaking recordings in its IndexedDB, `ielts-recordings`). The library finds it from the folder name with
`-test` shortened to `-t`, so the folder `book-1-test2` needs the id `book-1-t2`.

## TEST

| Field | Meaning |
|---|---|
| `passages` | Reading passages: `title`, `lead`, `paras` (text, a list of texts, or `{ "h": "Heading" }`), `letters` (label paragraphs A, B, C), `note` (footnotes), `groups`. These texts may hold `<i>` and `<b>`; other markup shows as typed |
| `key` | Reading answers: `{ "1": ["jewellery", "jewelry"], ... }`. Any listed spelling counts |
| `either` | Questions whose answers may come in any order: `[[20, 21]]` |
| `listening` | `parts` (`audio`, `wait` seconds after the part, `script`, `groups`), `key`, `either`, `show` (how to print an answer) |
| `script` | The audioscript of a Listening part: a list of page images, or lines `[seconds, "Speaker", "text"]` where `<u data-n="7">` marks the words that answer question 7 |
| `writing` | Two tasks: `mins`, `min` (words), `pre`, `topic` (paragraphs), `post`, `img`, `alt` |
| `speaking` | `topic` and `qs` for Part 1, the Part 2 `card` ("Describe ..."), its `points` and `end`, and `talk` for Part 3: `[[topic, [questions]], [topic, [questions]]]`. Leave it out and the test has no Speaking paper |
| `speaking.voice` | Optional recording of the examiner: `src`, one audio file, and `at`, which gives the start and end in seconds of each sentence: `{ "Thank you.": [103.4, 104.6], ... }`. `interview()` in common.js lists the sentences. Without it the browser's own English voice reads the questions |

Question groups have `q` (first and last number), `ins` (instructions), `type` and the fields for that type:

- `gap`: `html` with `[[7]]` where answer box 7 goes (`[[7£]]` puts a pound sign first)
- `list`: like `gap`, but filled from the lettered `opts`; `first` shows the list above the text
- `tfn`: `items`, and `opts` with each choice and its meaning (True/False/Not Given or Yes/No/Not Given)
- `mc`: `items` as `[question, [options]]`, optional `title`
- `match`: `items` matched to `letters`, or to lettered `opts` with `boxTitle` and `itemTitle` (`last` puts the box below); `img` and `alt` for maps
- `multi`: choose as many of `opts` as there are question numbers; `stem`
