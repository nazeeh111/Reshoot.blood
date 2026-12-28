import {readFileSync} from 'node:fs';
import {engine} from '../benchmark/io.mjs';
import {Laboratory} from '../studio/surface.mjs';
export function apparatus(){
  return {e:engine(),lab:new Laboratory(readFileSync('studio/lab.wasm'))};
}
