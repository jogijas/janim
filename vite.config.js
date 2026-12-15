import { defineConfig } from 'vite';

const banner = `/*!
* Copyright (c) 2026-present, Author: J.S.Jasrotia
* This Source Code Form is subject to the terms of the Mozilla Public
* License, v. 2.0. If a copy of the MPL was not distributed with this
* file, You can obtain one at https://www.mozilla.org/en-US/MPL/2.0/
*/`;

export default defineConfig({
    base: '/janim/',
    build: {
        outDir: 'janim',
        emptyOutDir: true,
        sourcemap: false,
        rollupOptions: {
            output: {
                banner,
            },
        },
    },
});
