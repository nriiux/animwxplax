import { describe, it, expect } from 'vitest';
import { addRecentSearch, orderExplore } from '@/lib/explore';
const items = [{title:'Zeta',year:2020,anilistId:1,slug:'z',cover:''},{title:'Alpha',year:2026,anilistId:2,slug:'a',cover:''}];
describe('explore ordering and recent searches', () => {
 it('keeps popularity order as delivered by the catalog', () => expect(orderExplore(items,'popular').map(x=>x.title)).toEqual(['Zeta','Alpha']));
 it('orders loaded titles alphabetically without mutating input', () => {expect(orderExplore(items,'alphabetical').map(x=>x.title)).toEqual(['Alpha','Zeta']);expect(items[0]?.title).toBe('Zeta');});
 it('orders loaded results by newest year', () => expect(orderExplore(items,'newest')[0]?.year).toBe(2026));
 it('deduplicates recent searches and moves the repeated title to the top', () => expect(addRecentSearch(['Naruto','One Piece'],'one piece')).toEqual(['one piece','Naruto']));
 it('does not remember incomplete searches', () => expect(addRecentSearch(['Naruto'],'ab')).toEqual(['Naruto']));
 it('bounds recent searches to eight', () => expect(addRecentSearch(Array.from({length:8},(_,i)=>`anime ${i}`),'Naruto')).toHaveLength(8));
});
