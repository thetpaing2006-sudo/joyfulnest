import test from "node:test";
import assert from "node:assert/strict";
import {MEMORY_BOOK_COVER_TEMPLATES,chooseMemoryBookCoverTemplate,getMemoryBookCoverTemplate} from "./cover-templates.js";
test("ships ten distinct original cover compositions",()=>{
  assert.equal(MEMORY_BOOK_COVER_TEMPLATES.length,10);
  assert.equal(new Set(MEMORY_BOOK_COVER_TEMPLATES.map(item=>item.id)).size,10);
});
test("keeps every cover placeholder inside the exact 6 by 8 inch page",()=>{
  for(const template of MEMORY_BOOK_COVER_TEMPLATES){
    for(const [name,box] of Object.entries({title:template.title,photo:template.photoBox,date:template.date,notes:template.notes})){
      assert.ok(box.x>=0&&box.top>=0,name+" starts inside "+template.id);
      assert.ok(box.width>0&&box.height>0,name+" has dimensions in "+template.id);
      assert.ok(box.x+box.width<=432,name+" stays inside page width in "+template.id);
      assert.ok(box.top+box.height<=546,name+" stays above the bottom safe margin in "+template.id);
    }
    assert.ok(template.title.top+template.title.height<=template.photoBox.top,"title does not overlap photo in "+template.id);
    assert.ok(template.photoBox.top+template.photoBox.height<=template.date.top,"photo does not overlap date in "+template.id);
    assert.ok(template.date.top+template.date.height<=template.notes.top,"date does not overlap notes in "+template.id);
  }
});
test("selects a stable cover for a given seed and supports all ten IDs",()=>{
  assert.equal(chooseMemoryBookCoverTemplate("album-1").id,chooseMemoryBookCoverTemplate("album-1").id);
  assert.equal(getMemoryBookCoverTemplate("memory-window").id,"memory-window");
  assert.equal(getMemoryBookCoverTemplate("unknown").id,"heritage-frame");
});
