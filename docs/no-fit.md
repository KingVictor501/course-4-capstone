# No picture or PDF in this job: the no-fit note

Everyone here is made up: Ben, Fade Factory and every client. The picture-reading assignment asks for a job that reads pictures or PDFs. This job reads appointment rows, so this is the note I wrote saying why it does not fit and what would have to change.

My no-fit: nothing my worker reads is a picture or a PDF. I checked every input in my scoping doc's data line.

1. Appointment rows. Date and time, barber, client code, client's first name, services, price, status and the client's running no-show count. These are typed fields in my own database, saved as a row each. A row can't hold a file, and the app has no upload spot, file field or image handling anywhere.

2. The optional short note on a row. It is plain text. The app cleans it and checks it for anything instruction-like before the worker sees it (a hostile one is flagged suspicious and handed to me). It is the only free-text input, and it is words, not a picture.

3. A flagged client's past visits: how often they come, how many services, what they spent. These are worked out from the same rows, so they are numbers.

4. Anything outside the database. My data line says the worker never reads anything outside this app's database, so no outside file, attachment or link is read either.

Two other inputs sit near the job but aren't its data. Ben's answer on his page is one of two buttons, plus a note of 1 to 500 characters of plain text that only I read, on my status page. The worker's own rules and task files are text.

What would have to change for a picture or PDF to appear: the job itself. For example, if clients sent a photo of a deposit receipt, or the shop's booking tool exported a PDF appointment book, the worker would have something to read. I would then need an upload spot that checks what a file really is and caps its size, a new read-only ability on the worker's door that checks the stop switch first and logs the record and file type, never the contents, a "Pictures and PDFs" section in the worker's rules, and a new line in my scoping doc's data line. None of that is part of the job today, so I left the door alone: it still reads appointment rows and saves proposals, and nothing else.
