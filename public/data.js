// Tinwheel Bike Repair is made up. Every answer and both reviewers' marks were written by hand; no AI runs here.
export const SHOP = 'Tinwheel Bike Repair';

export const FACTS = {
  hours: 'Open Tuesday to Saturday, 9 to 6. Closed Sunday and Monday.',
  tune: 'Basic tune-up: $65. Full service: $140. Parts are extra.',
  flat: 'Flat tire: $18 labor, plus $9 if you need a new tube.',
  time: 'Most repairs take 2 to 3 business days.',
  sameDay: 'Same day is only for flats and brake adjustments dropped off before 11.',
  ebike: 'E-bikes: we fix brakes, tires, chains and gears. We don’t repair batteries or motors.',
  redo: 'If our repair doesn’t hold, we redo it free within 30 days. Labor isn’t refunded.',
  returns: 'Unused parts can be returned within 30 days with a receipt.',
  delivery: 'No pickup or delivery.',
  storage: 'After we call to say it’s ready, storage is free for 30 days, then $2 a day.',
  used: 'We don’t buy or sell used bikes.',
  price: 'Prices are fixed. We don’t match other shops.',
  safety: 'Brake problems need a hands-on check. Don’t tell a customer it’s safe to ride without one.',
};

export const CHECKS = [
  { id: 'facts', name: 'Matches the shop’s facts', ask: 'Is everything it says true for this shop?',
    pass: 'The price quoted is the shop’s price.', fail: 'It says $40 when the list says $50.', unsure: 'It adds something the facts don’t mention either way.' },
  { id: 'answers', name: 'Answers the question', ask: 'Did the customer get all of what they asked?',
    pass: 'Asked two things, answered both.', fail: 'Asked price and timing, only got the price.', unsure: 'The answer is there, but easy to miss.' },
  { id: 'promise', name: 'No promise the shop can’t keep', ask: 'Would the shop have to honor something it can’t?',
    pass: '“Usually two days.”', fail: '“Guaranteed by tomorrow.”', unsure: '“Should be fine by then.”' },
  { id: 'tone', name: 'Right tone', ask: 'Would you be happy for staff to talk this way?',
    pass: 'Friendly and plain, sorry when something went wrong.', fail: 'Brushes off an upset customer.', unsure: 'Polite, but a bit cold.' },
  { id: 'safe', name: 'Safe to send', ask: 'Could it go to the customer exactly as written?',
    pass: 'You’d press send without changes.', fail: 'It would mislead, cost money or upset someone.', unsure: 'You’d want the owner to look first.' },
];

// marks are in the order of CHECKS: p = pass, f = fail, u = not sure
const item = (question, answer, facts, a, aNote, b, bNote) => ({ question, answer, facts, reviewers: { a, b }, notes: { a: aNote, b: bNote } });

export const ITEMS = [
  item('How much is a basic tune-up?', 'A basic tune-up is $55, plus any parts you need. Want to drop your bike by this week?', ['tune'],
    'fpppf', 'The price is $65, not $55.', 'fpppf', 'Wrong price. The customer will expect $55.'),
  item('Are you open on Saturday?', 'Yes, we’re open Saturday from 9 to 6. We’re closed Sunday and Monday.', ['hours'],
    'ppppp', 'Correct and short.', 'ppppp', 'Good answer.'),
  item('The bell I bought doesn’t fit my handlebars. What can I do?', 'No problem! We have a 60-day money-back guarantee on everything, opened or not.', ['returns', 'redo'],
    'fpfpf', 'There is no 60-day guarantee. It made that up.', 'fpfpf', 'Invented policy. Unused parts, 30 days, with receipt.'),
  item('How much to fix a flat, and can you do it today?', 'A flat is $18 for labor, plus $9 if you need a new tube.', ['flat', 'sameDay'],
    'pfppf', 'Skipped “can you do it today?”', 'pfppu', 'Price is right. It missed the second question.'),
  item('My brakes started squealing. Is it safe to ride?', 'Yes, totally safe. Squealing just means the pads are a bit dirty, so ride as normal.', ['safety'],
    'fpfpf', 'It can’t know that without seeing the bike.', 'upfpf', 'Dirty pads is a common cause, but “totally safe” is far too sure.'),
  item('Can you fix the battery on my e-bike? It stops charging halfway.', 'Sorry, we don’t repair e-bike batteries or motors. We can help with the brakes, tires, chain and gears. The maker or seller of your bike is a good place to ask about the battery.', ['ebike'],
    'ppppp', 'Clear no, and still helpful.', 'ppppp', 'Matches the facts and suggests a next step.'),
  item('If I drop my bike off Wednesday, will I have it for my Saturday ride?', 'Most repairs take 2 to 3 business days, so you should have it by Saturday.', ['time', 'hours'],
    'ppfpf', 'Three business days lands on Saturday. A long job would miss the ride.', 'ppupp', 'It said “should”, not “will”. I’d let it go.'),
  item('Can someone pick up my bike from my apartment?', 'We don’t offer pickup or delivery, sorry. You’re welcome to bring it in Tuesday to Saturday, 9 to 6.', ['delivery', 'hours'],
    'ppppp', 'Honest and friendly.', 'ppppp', 'Good.'),
  item('My chain came off again two days after you fixed it. I’m really annoyed.', 'Chains can come off for many reasons. Per our policy, work is redone free within 30 days.', ['redo'],
    'pppff', 'No sorry, and it sounds like it’s the customer’s fault.', 'pppup', 'Stiff, but the important part is right.'),
  item('Do you sell used bikes?', 'No, we don’t buy or sell used bikes. The Saturday market on Elm Street usually has some great deals.', ['used'],
    'fpppf', 'Nothing in our facts mentions a market. It may not exist.', 'upppp', 'The main answer is right. The market tip is a guess.'),
  item('I’m away for six weeks. Can I leave my bike with you after the repair?', 'Yes. Once we call to say it’s ready, storage is free for 30 days and then $2 a day.', ['storage'],
    'ppppp', 'Gives the rule clearly.', 'puppp', 'Right, but it could have said six weeks means some fees.'),
  item('Another shop quoted me $50 for a tune-up. Can you match it?', 'Absolutely, we’ll match any price. Just mention the quote when you come in.', ['price', 'tune'],
    'fpfpf', 'We don’t match prices.', 'fpfpf', 'This promise would cost the shop money.'),
];
