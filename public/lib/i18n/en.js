// English texts of the API, picked with "lang": "en". Same keys as ru.js.

export default {
  locale: 'en-US',
  plural: (value, forms) => (Math.abs(value) === 1 ? forms.one : forms.many),

  score: {
    empty: 'Empty',
    very_weak: 'Very weak',
    weak: 'Weak',
    medium: 'Medium',
    strong: 'Strong',
    excellent: 'Excellent'
  },

  time: {
    beyond: 'Practically impossible to brute-force',
    instant: 'Instantly',
    underSecond: 'Less than a second',
    and: ' and ',
    units: {
      year: { one: 'year', many: 'years' },
      day: { one: 'day', many: 'days' },
      hour: { one: 'hour', many: 'hours' },
      minute: { one: 'minute', many: 'minutes' },
      second: { one: 'second', many: 'seconds' }
    }
  },

  weaknesses: {
    empty: 'Enter at least one character.',
    too_short: 'Fewer than 8 characters — a password like this is easy to brute-force.',
    short: 'Make it 12+ characters long for a noticeable gain in strength.',
    repeated: 'Repeated characters add no strength.',
    few_unique: 'Too few different characters.',
    common_pattern: 'The password contains a common pattern found in breached databases.',
    sequence: 'Character sequences are guessed instantly.',
    keyboard: 'Simple keyboard walks are easy to recognise.',
    date: 'Birth years and dates are common in passwords.',
    low_entropy: 'Low entropy — mix different kinds of characters.',
    no_letters: 'Add letters to widen the range of possibilities.',
    no_digits: 'Digits make brute-forcing harder and add strength.',
    no_symbols: 'Special characters raise entropy if they are easy for you to remember.'
  },

  strengths: {
    very_long: 'A very long password keeps a safety margin for years.',
    long: '12+ characters raise the strength sharply.',
    mixed_case: 'Mixed case makes guessing harder.',
    letters_digits: 'Letters combined with digits give more combinations.',
    symbols: 'Special characters add entropy.',
    unicode: 'Unicode characters widen the alphabet, if the service accepts them.',
    high_entropy: 'High entropy — the password resists brute force.'
  },

  // Advice on this very password: {fragment} is the piece of it the advice is
  // about, {count} a number, {times} the word for «times» that goes with it.
  // Each tip is followed by an example of the password with that one fix.
  tips: {
    breached: 'This password is in breach databases, {count} times. It is tried first however long it is: change it everywhere you use it and never use it again. For example, to this:',
    chunk: 'The password is “{fragment}” repeated {count} {times}: a repeat is guessed as one piece. Keep “{fragment}” once and add words:',
    keyboard: '“{fragment}” is a walk along the keyboard, one of the first things tried. Put words in its place:',
    sequence: '“{fragment}” is digits in a row, guessed at once. Replace them with random ones:',
    date: '“{fragment}” looks like a year or a date. Birth years and dates that matter to you are tried among the first — put words there instead:',
    common: '“{fragment}” is one of the most common words in leaked passwords. Replace it with words that have nothing to do with you:',
    common_leet: '“{fragment}” is “{word}” with letters swapped for digits and signs. Those swaps are tried together with the word — use other words:',
    run: '“{fragment}” is one character {count} {times} in a row, which adds almost nothing. Keep one and add a word:',
    shape: 'A capital only at the start, digits and signs only at the end — most passwords look like that (“Word2024!”), and guessing starts with this shape. Move them inside:',
    lengthen: 'The length is {length}, {count} short of 12. The easiest fix is a word:',
    upper: 'No capital letters. Make a letter in the middle a capital — a capital first letter is tried first:',
    digits: 'No digits. Put a couple of digits in the middle, not at the end — digits at the end are tried first:',
    symbol: 'No special characters. Put one between parts of the password, not at the end:'
  },

  times: { one: 'time', many: 'times' },

  words: ['Summit', 'Beacon', 'Cedar', 'Sunrise', 'Breeze', 'Anchor', 'Sail', 'Comet'],

  errors: {
    not_string: 'The password must be a string.',
    too_long: 'The password is too long. 128 characters at most.',
    internal: 'Something went wrong. Please try again later.',
    breach_unavailable: 'The breach check is temporarily unavailable.',
    too_large: 'The request is too large.',
    bad_json: 'Malformed JSON.',
    rate_limited: 'Too many requests. Try again in a minute.'
  }
};
