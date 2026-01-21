#! /usr/bin/env node
/**
  * Copyright 2023 Adligo Inc / Scott Morgan
  *
  * Licensed under the Apache License, Version 2.0 (the "License");
  * you may not use this file except in compliance with the License.
  * You may obtain a copy of the License at
  *
  *     http://www.apache.org/licenses/LICENSE-2.0
  *
  * Unless required by applicable law or agreed to in writing, software
  * distributed under the License is distributed on an "AS IS" BASIS,
  * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  * See the License for the specific language governing permissions and
  * limitations under the License.
  */

import fs from 'fs';
import path from 'path';
const { spawnSync } = require('child_process');

const CONFIG_PATH = 'fm-config.json';
console.log("running in " +process.env.pwd);

// 1. Error check for the config file
if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Burp! The config file "${CONFIG_PATH}" does not exist.`);
}

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const { outFile, inFiles } = config.outFiles[0];

// 2. Error check for the source directory
if (!fs.existsSync(inFiles.dir)) {
    throw new Error(`Source directory "${inFiles.dir}" not found.`);
}

export interface I_FsCtx {
  readFile(dir: string, file: string): string[];
}

export class FsCtx {
  readFile(dir: string, file: string): string[] {
    const fullPath = path.join(dir, file);
    const lines = fs.readFileSync(fullPath, 'utf8').split('\n');
    return lines;
  }
}
let cleanDirMap: Map<string, boolean> = new Map();
let fsCtx = new FsCtx();
let pwd = process.env.pwd;

config.outFiles.forEach((entry: any) => {
    const { outFile, inFiles } = entry;
    const { dir, mergeStartLine, filesRegEx } = inFiles;

    // Convert glob-style "*.mts" to a simple Regex
    const extension = filesRegEx.replace('*', '');

    // 3. Check source directory
    if (!fs.existsSync(dir)) {
        console.warn(`Skipping: Directory "${dir}" not found.`);
        return;
    }

    // 4. Read and Filter Files
    const files = fs.readdirSync(dir)
        .filter(f => f.endsWith(extension))
        .sort();

    if (files.length == 0) {
      throw new Error("No input files found for extension " + extension);
    }
    
    var allLines : string[] = fsCtx.readFile(dir, files[0]);
    // 5. Process and Merge based on mergeStartLine 
    for (var i = 1; i < files.length; i++) {
      let fileLines = fsCtx.readFile(dir, files[i]);
      allLines.concat(fileLines.slice(mergeStartLine, fileLines.length));
    }

    // 6. Ensure output path exists and write file
    const outputDir = pwd + '/' + path.dirname(outFile);
    console.log(`Writing to ${outputDir}`);
    
    if (fs.existsSync(outputDir)) {
      if (!cleanDirMap.has(outputDir)) {
        fs.rmdirSync(outputDir);
        if (fs.existsSync(outputDir)) {
          throw Error("Failed to remove dir " + outputDir);
        }
        cleanDirMap.set(outputDir, false);
        console.log(`Successfully cleaned ${outputDir}`);
      } 
    }
    
    if (cleanDirMap.get(outputDir) == false) {
      fs.mkdirSync(outputDir, { recursive: true });
      if (!fs.existsSync(outputDir)) {
        throw Error("Failed to create " + outputDir);
      }          
    }
    console.log(`Successfully created ${outputDir}`);

    fs.writeFileSync(outFile, allLines.join('\n'), { encoding: 'utf8' });
    console.log(`Successfully created: ${outFile} from ${files.length} files.`);
});