// Story beats shown before each chapter and at the end. Lines marked `voice` are
// the old keeper speaking (synthetic voice, assets/audio/voice/<key>.mp3).

export const STORY = {
  prologue: {
    kicker: 'Prologue',
    title: 'The night of the boats',
    body: [
      { text: 'Every winter the fishing boats of Ripplewick come home after dark, steering by the lanterns that float on the lake.' },
      { text: 'For fifty years old Bram rang the lake bells that wake those lanterns. Tonight his hands shake too much to hold the rope.' },
      { voice: true, key: 'prologue', text: '"Here. You have good ears. A lantern lights only where two ripples meet, on the very same beat. Not one beat early. Not one late."' },
    ],
  },
  'first-light': {
    kicker: 'Chapter one',
    title: 'First Light',
    body: [
      { text: 'Drag a bell onto open water. The number on a bell is how many beats its ripple travels before it fades.' },
      { text: 'Tap a bell on the lake to see when its ripple reaches each square. When every bell is placed, ring them all at once.' },
      { voice: true, key: 'first-light', text: '"Listen first. Ring second."' },
    ],
  },
  'owl-isles': {
    kicker: 'Chapter two',
    title: 'The Owl Isles',
    body: [
      { text: 'Owls sleep on the old mooring posts of the east shore. If a ripple touches even one post, the whole flock lifts into the dark.' },
      { voice: true, key: 'owl-isles', text: '"Let them sleep. A bell that is too strong is as bad as one that is too weak."' },
    ],
  },
  reedwater: {
    kicker: 'Chapter three',
    title: 'Reedwater',
    body: [
      { text: 'In the shallows the reeds drink sound. Pushing into a reed square costs a ripple two beats instead of one, so it arrives later and fades sooner.' },
      { voice: true, key: 'reedwater', text: '"The short way is not always the quick way. My wife never let me forget it."' },
    ],
  },
  'marens-bells': {
    kicker: 'Chapter four',
    title: "Bram's Bells",
    body: [
      { text: 'Some bells were sunk in stone long before you were born. They have no rope you can move. You can only answer them.' },
      { voice: true, key: 'marens-bells', text: '"I set those bells for the boats of my youth. Make them sing with yours."' },
    ],
  },
  'great-lantern': {
    kicker: 'Chapter five',
    title: 'The Great Lantern',
    body: [
      { text: 'At the harbour mouth hangs the Great Lantern, three wicks wide. It lights only when three ripples arrive on the same beat.' },
      { text: 'The last boat out tonight belongs to Bram\'s son.' },
      { voice: true, key: 'great-lantern', text: '"Three voices, one breath. Bring my boy home."' },
    ],
  },
  ending: {
    kicker: 'Dawn',
    title: 'Homecoming',
    body: [
      { text: 'Light by light, the harbour opens. One by one the boats slide home along the lanterns you woke.' },
      { text: "The last and slowest boat is his son's. Bram does not move until its hull bumps the pier." },
      { voice: true, key: 'son', text: '"There you are, boy. Come in. Warm your hands."' },
      { voice: true, key: 'ending', text: '"You hear it now, don\'t you. Where things meet."' },
      { text: 'Thank you for playing Ripplewick.' },
    ],
  },
};

export const CHAPTER_BLURBS = {
  'first-light': 'Two ripples, one beat.',
  'owl-isles': 'Do not wake the owls.',
  reedwater: 'Reeds slow the water.',
  'marens-bells': 'Bells that cannot move.',
  'great-lantern': 'Three ripples at once.',
};

// One spoken line in the middle of each chapter (voice: assets/audio/voice/<key>.mp3).
export const LEVEL_LINES = {
  'first-light-4': { key: 'line-first', text: 'My boy used to count the beats out loud. Always wrong.' },
  'owl-isles-4': { key: 'line-owls', text: 'Past midnight. He is usually in by now.' },
  'reedwater-4': { key: 'line-reeds', text: 'Fog on the far water. I hope he remembers these reeds.' },
  'marens-bells-4': { key: 'line-bells', text: 'I rang this one the night he was born.' },
  'great-lantern-4': { key: 'line-lantern', text: 'I can hear his oars. Or I think I can.' },
};

// Short coaching lines for the very first levels.
export const LEVEL_TIPS = {
  'first-light-1': 'A bell\'s number is how many beats its ripple travels. Drag both bells onto the water.',
  'first-light-2': 'Bram: "Listen first. Ring second." The coloured numbers under a lantern show when each ripple gets there.',
  'first-light-3': 'Tap a placed bell to see the beat its ripple reaches every square.',
  'owl-isles-1': 'Keep every ripple off the owls. Tap a bell to read its beats.',
  'reedwater-1': 'Reeds cost two beats to cross.',
  'marens-bells-1': 'The silver bell is fixed. Place yours to meet its ripple.',
  'great-lantern-1': 'The Great Lantern needs three ripples on the same beat.',
};
