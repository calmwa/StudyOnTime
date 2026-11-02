import test from "node:test";
import assert from "node:assert/strict";
import { correctionActions, feedbackLabel, previewRelationshipCorrection } from "../lib/knowledge-mirror-corrections.ts";
const edge = {id:"one",from:"a",to:"b",type:"prerequisite_of"};
test("correction previews preserve original candidates and label proposals as unreviewed",()=>{
  const prior = {...edge};
  assert.deepEqual(previewRelationshipCorrection(edge,"propose_reverse",[edge]).proposed,{...edge,from:"b",to:"a"});
  assert.deepEqual(previewRelationshipCorrection(edge,"propose_part_of",[edge]).proposed,{...edge,type:"part_of"});
  assert.deepEqual(edge,prior);
  for(const kind of correctionActions) {assert.match(feedbackLabel(kind),/unreviewed/);assert.ok(kind.length<=32);}
});
test("correction validation rejects unsupported, no-op, symmetric, self, duplicate and partial graph changes",()=>{
  assert.match(previewRelationshipCorrection(edge,"verified",[edge]).error!,/supported/);
  assert.match(previewRelationshipCorrection(edge,"propose_prerequisite_of",[edge]).error!,/change/);
  assert.match(previewRelationshipCorrection({...edge,type:"related_to"},"propose_reverse",[]).error!,/symmetric/);
  assert.match(previewRelationshipCorrection({...edge,to:"a"},"propose_part_of",[]).error!,/itself/);
  assert.match(previewRelationshipCorrection(edge,"propose_related_to",[{...edge,id:"other",from:"b",to:"a",type:"related_to"}]).error!,/already exists/);
  assert.match(previewRelationshipCorrection(edge,"propose_reverse",[edge],true).error!,/partial/);
});
test("prerequisite cycles account for inverse depends-on edges and terminate on existing cycles",()=>{
  const edges = [edge,{id:"two",from:"a",to:"c",type:"prerequisite_of"},{id:"three",from:"b",to:"c",type:"depends_on"}];
  assert.match(previewRelationshipCorrection(edge,"propose_reverse",edges).error!,/cycle/);
  assert.match(previewRelationshipCorrection(edge,"propose_depends_on",edges).error!,/cycle/);
  assert.ok(previewRelationshipCorrection(edge,"propose_related_to",edges).proposed);
  assert.ok(previewRelationshipCorrection(edge,"propose_reverse",[{id:"loop",from:"c",to:"c",type:"prerequisite_of"}]).proposed);
});
