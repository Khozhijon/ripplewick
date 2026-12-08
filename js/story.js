// Story beats shown before each chapter and at the end. Lines marked `voice` are
// Maren speaking (optional voice files: assets/audio/voice/<key>.mp3).

export const STORY = {
  prologue: {
    kicker: 'Prologue',
    title: 'The night of the boats',
    body: [
      { text: 'Every winter the fishing boats of Ripplewick come home after dark, steering by the lanterns that float on the lake.' },
      { text: 'For fifty years old Maren rang the lake bells that wake those lanterns. Tonight her hands shake too much to hold the rope.' },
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
      { text: 'Owls sleep on the old mooring posts of the east shore. If a ripple touches a post, the whole flock lifts into the dark.' },
      { voice: true, key: 'owl-isles', text: '"Let them sleep. A bell that is too strong is as bad as one that is too weak."' },
    ],
  },
  reedwater: {
    kicker: 'Chapter three',
    title: 'Reedwater',
    body: [
      { text: 'In the shallows the reeds drink sound. Pushing into a reed square costs a ripple two beats instead of one, so it arrives later and fades sooner.' },
      { voice: true, key: 'reedwater', text: '"The short way is not always the quick way. My husband never learned that."' },
    ],
  },
  'marens-bells': {
    kicker: 'Chapter four',
    title: "Maren's Bells",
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
      { text: 'The last boat out tonight belongs to Maren\'s son.' },
      { voice: true, key: 'great-lantern', text: '"Three voices, one breath. Bring him home."' },
    ],
  },
  ending: {
    kicker: 'Dawn',
    title: 'Homecoming',
    body: [
      { text: 'Light by light, the harbour opens. One by one the boats slide home along the lanterns you woke.' },
      { text: 'The last hull bumps the pier. Maren is already there. She is not ringing anything. She is only listening.' },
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

// Short coaching lines for the very first levels.
export const LEVEL_TIPS = {
  'first-light-1': 'Drag both bells onto the water. Then press "Ring the bells".',
  'first-light-2': 'The coloured numbers under a lantern show when each ripple gets there.',
  'first-light-3': 'Tap a placed bell to see the beat its ripple reaches every square.',
  'owl-isles-1': 'Keep every ripple away from the owls.',
  'reedwater-1': 'Reeds cost two beats to cross.',
  'marens-bells-1': 'The silver bell is fixed. Place yours to meet its ripple.',
  'great-lantern-1': 'The Great Lantern needs three ripples on the same beat.',
};
