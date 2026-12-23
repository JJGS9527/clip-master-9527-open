// Stable IDs shared by the gallery builder and the avatar renderer. The first is the legacy default.
export const AVATAR_ORDER = [
  'cartoon-boy', 'fox', 'panda', 'corgi', 'bunny', 'chick', 'duck', 'caterpillar', 'turtle',
  'host-girl', 'stream-girl', 'jacket-boy', 'white-bunny', 'night-writer', 'study-girl',
  'dog-host', 'pink-girl', 'blue-cat', 'orange-cat'
]

// The rectangular frame leaves room for headphones, hair and the work surface.
const portraits = new Set(['host-girl', 'stream-girl', 'jacket-boy', 'night-writer', 'study-girl', 'dog-host', 'blue-cat'])
export const avatarWindowFor = (character: string) => portraits.has(character) ? 'rect' : 'circle'
