import { scenario } from '@testduet/given-when-then';
import { restore } from 'lastknowngood/fn.js';
import { UnorderedSet } from 'lastknowngood/set.js';
import assert from 'node:assert';
import { afterEach, beforeEach, describe, it } from 'node:test';

scenario(
  'simple',
  bdd => {
    bdd
      .given('a populated Set', () => new UnorderedSet([1]))
      .and('an element is added', set => {
        set.add(2);

        return set;
      })
      .when('restore is called', set => {
        restore(set);
      })
      .then('should restore', set => {
        assert.deepEqual(Array.from(set), [1]);
      });
  },
  { afterEach, beforeEach, describe, it }
);
