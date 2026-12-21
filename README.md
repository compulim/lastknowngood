# `lastknowngood`

Data structures with checkpoint/restore capability and designed for performance.

## How to use

```ts
import { checkpoint, restore } from 'lastknowngood/fn.js';
import { OrderedSet } from 'lastknowngood/set.js';
import { assert } from 'node:assert';

const set = new OrderedSet(); // Share same API as JavaScript native Set class.

set.add(1);
assert(set.has(1), true); // `true`, dirty read.

checkpoint(set);

set.add(2);
assert.deepEqual(Array.from(set), [1, 2]);

restore(set);

assert.deepEqual(Array.from(set), [1]);
```

### Lock/unlock

```ts
import { lock, unlock } from 'lastknowngood/fn.js';
import { OrderedSet } from 'lastknowngood/set.js';
import { assert } from 'node:assert';

const set = new OrderedSet();

lock(set);

try {
  set.add(1);
} catch {
  // Throw, because the set is locked for editing.
}

unlock(set);
set.add(1); // Succeed.
```

> Lock can only be called where there are no changes to check-in. Restore can only be called when unlocked. Further read: [orthogonality of checkpoint/restore and lock/unlock](#is-checkpointrestore-orthogonal-to-lockunlock).

## API

```ts
import { checkpoint, restore, hasChanges, lock, unlock, isLocked } from 'lastknowngood/fn.js';
import { Array as LastKnownGoodArray } from 'lastknowngood/array.js';
import { OrderedMap, StrictOrderedMap, UnorderedMap } from 'lastknowngood/map.js';
import { OrderedSet, StrictOrderedSet, UnorderedSet } from 'lastknowngood/set.js';

type CheckpointTarget = LastKnownGoodArray | OrderMap | StrictOrderedMap | UnorderedMap | OrderedSet | StrictOrderedSet | UnorderedSet;

checkpoint(target: CheckpointTarget): void;
restore(target: CheckpointTarget): void;
hasChanges(target: CheckpointTarget): boolean; // true, change-then-revert will keep this true, not a contentful check.

lock(target: CheckpointTarget): void;
unlock(target: CheckpointTarget): void;
isLocked(target: CheckpointTarget): boolean; // true, all setting function will throw.

type LastKnownGoodArray = Array; // Behaviorially very similar to Array.

type OrderedMap = Map;
type StrictOrderedMap = Map;
type UnorderedMap = Map;

type OrderedSet = Set;
type StrictOrderedSet = Set;
type UnorderedSet = Set;
```

### Differences between `OrderedXXX`, `StrictOrderedXXX`, `UnorderedXXX`

> Array is always strict-ordered.

We offer 3 variants for performance reason. The decision tree:

- Do your system rely on the order of elements in `.keys()`/`.values()`/`[Symbol.iterable]` et al.?
   - Yes, do your system use `structuredClone` or JavaScript native `Map/Set.prototype.*` on the data structure?
      - Yes, use `StrictOrderedXXX`
      - No, use `OrderedXXX`
   - No, use `UnorderedXXX`
- When in doubt: use `OrderedXXX`

#### Technical

> Iterators means `entries`, `forEach`, `keys`, `values` and `[Symbol.iterator]`.

Philosophy:

- `UnorderedSet` does not restore order (cheapest)
- `OrderedSet` restore order lazily (expensive only when calling functions that requires ordering)
- `StrictOrderedSet` restore order eagerly (always expensive)

> Note: for `OrderedXXX`, calling some functions, such as `difference()`, would also requires reordering, where it is not needed for `UnorderedXXX.difference`. Always use `UnorderedXXX` if ordering is not a concern.

```ts
const set = new XXXSet(); // OrderedSet, StrictOrderedSet, UnorderedSet

set.add(1);
set.add(2);
checkpoint(set);

set.remove(1);
restore(set);

// Userland would expect the iterable is [1, 2].
// However, it was restored as [2, 1] by simplying adding 1 back.

const valuesFromStructuredCloneBeforeIterator = Array.from(structuredClone(set)); // Notes: intentionally call before iterators.
const values = Array.from(set); // Notes: Array.from will call our iterators `set[Symbol.iterator]`.
const valuesFromStructuredCloneAfterIterator = Array.from(structuredClone(set)); // Notes: intentionally call after iterators.

// UnorderedSet: do not restore
assert.deepEqual(valuesFromStructuredCloneBeforeIterator, [2, 1]); // Not restored.
assert.deepEqual(values, [2, 1]); // After restore, the order is not restored.
assert.deepEqual(valuesFromStructuredCloneAfterIterator, [2, 1]); // Not restored.

// OrderedSet: lazy restore
assert.deepEqual(valuesFromStructuredCloneBeforeIterator, [2, 1]); // Not restored before any iterators is called.
assert.deepEqual(values, [1, 2]); // After restore, the order is restored lazily, when any iterators is called.
assert.deepEqual(valuesFromStructuredCloneAfterIterator, [1, 2]); // Iterators are called, the order is restored, structuredClone will see correct order.

// StrictOrderedSet: eager restore
assert.deepEqual(valuesFromStructuredCloneBeforeIterator, [1, 2]); // The order is restored.
assert.deepEqual(values, [1, 2]); // After restore, the order is restored eagerly.
assert.deepEqual(valuesFromStructuredCloneAfterIterator, [1, 2]); // The order is restored.
```

## Behaviors

### Why is this package named "last known good"?

The naming implies some impressions:

- Rollback
- One version only
- Journaling
- Atomic (to some degree)

### How is this package born?

Both transaction and immutability is great for defensive programming.

We are building a high performance in-memory graph that could easily store 100,000 nodes and 100,000+ edges.

The system is consistent atomically. An atom could be applying multiple edits to multiple nodes. There are rules to guide how these nodes are shaped. Some rules can only be validated at commit-time, for example, "all referenced nodes must exist in the system."

Thus, transaction is required.

In addition, immutability is great for protecting the system integrity: if it guarantee consistency, it must be consistent.

Thus, lock is added.

### Why in-place algorithm?

> In-place algorithm means modifications are made immediately (a.k.a. dirty read, or "naive").

We tried a few approaches:

- Session-based with clean read
  - Open an edit session and wait for commit/rollback
  - Read outside of edit session is clean
  - Read/write inside edit session is dirty (in-place)
  - Verdict: if we allow system to hold on to previous versions for prolonged period, potentially need to branch the object multiple versions, which complicate performance budgeting
- Session-based with dirty read
  - Similar to "clean read" variant, but "read outside of edit" is dirty
  - Verdict: not really need session as everyone read dirty

We settled with JavaScript approach: in-place algorithm. It is semantically simpler and most developers familiar with.

### Why lock/unlock?

Immutable is great on data protection perspective. Able to transit between mutable and immutable state is nice.

Lock/unlock is our mechanism to prevent accidental changes. All of our data structures is unlocked initially just like JavaScript.

Lock/unlock is an afterthought. Although they can be implemented in another layer, we think they are useful for many system designs, thus we are bringing them in this package.

Let us know: we are open to extract lock/unlock into another layer/package for simplicity and performance concern.

### One version only

To support multiple version, we need to handle branching of versioned objects, which complicate performance budgeting in system design.

```ts
const set = new OrderedSet();

set.add(1);
checkpoint(set);

assert.deepEqual(Array.from(set), [1, 2]);

set.add(2);
restore(set);

assert.deepEqual(Array.from(set), [1]);

restore(set); // Further restore is no-op.

assert.deepEqual(Array.from(set), [1]);
```

### Why forbidding subclassing?

The code complexity added to enable subclassing does not scale well to support this feature, especially on array side, where supporting behavior parity of `Array.from`/`Array.of` alone is costing more than 200 lines of code and is fragile (copying JavaScript engine behavior.)

### Why use `Proxy` for array? Isn't it expensive on performance side?

Let us know: we know no other cheaper ways.

### Why there is no object?

We did a proof-of-concept on an (expando) object. It is doable via `Proxy`. The (line of code) cost to build one would be between array (expensive) and map/set (cheap).

Let us know your story.

### Is checkpoint/restore orthogonal to lock/unlock?

They are not orthogonal (a.k.a. independent), but not tightly-coupled either. Two couplings:

- `lock()` cannot be called where there are changes (`hasChanges()` return `true`)
   - Not a commeon case to lock/unlock when there are changes pending check-in
- `restore()` cannot be called when the data structure is locked (`isLocked()` return `true`)
   - Restore can potentially modify the content, which would be guarded by `lock()`

### Can I build my own data structures?

Every data structure is unique.

We did not export our internal `Journal` class as it is not very useful outside of our case. We did not use our `Journal` class for our `Array` class because it would not fit nicely.

However, you can use our registered/named symbols. Our `checkpoint()`/`restore()`/`hasChanges()`/`lock()`/`unlock()`/`isLocked()` work over these symbols.

*The importance of this package is not its implementation. We spent most of our time on refining philosophy, paradigm, and usage pattern.*

### Why `UnorderedXXX` perform much better than `OrderedXXX` and `StrictOrderedXXX`?

JavaScript does not allow us to modify the order. After restore, re-adding one earlier element involve removing all elements after it, adding the removed element, then re-adding all elements after it.

## Deep dive

- For every change: assert `!isLocked()`, then make the change and journal it
- `checkpoint()`: clear the journal
- `restore()`: assert `!isLocked()`, then replay the "inverse of" journal and call `checkpoint()`
- `lock()`: assert `!hasChanges()`, then set the locked flag
- `unlock()`: unset the locked flag

## Prior arts

These projects inspired us on building this package:

- Immer
- Immutable.js
- `Object.freeze()`

## Contributions

Like us? [Star](https://github.com/compulim/lastknowngood/stargazers) us.

Want to make it better? [File](https://github.com/compulim/lastknowngood/issues) us an issue.

Don't like something you see? [Submit](https://github.com/compulim/lastknowngood/pulls) a pull request.
