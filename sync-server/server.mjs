
import { Server } from '@hocuspocus/server';
import * as Y from 'yjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import {initializeDatabase,loadDocument,saveUpdate,compactDocument,saveVersion,getVersions,getVersion} from './persistence.mjs';
const jwtSecret = process.env.JWT_SECRET;
const internalSecret = process.env.INTERNAL_SECRET;

if (!jwtSecret || !internalSecret) {
    throw new Error('Missing server secrets');
}

await initializeDatabase();

const server = new Server({

    port: Number(process.env.WS_PORT || 1234),

    async onAuthenticate(data) {

        const claims = jwt.verify(
            data.token,
            jwtSecret,
            {
                algorithms: ['HS256'],
                issuer: 'mirro',
                audience: 'mirro-client'
            }
        );

        if (claims.board_id !== data.documentName) {
            throw new Error('Board access denied');
        }

        if (!['owner', 'editor', 'commenter', 'viewer']
            .includes(claims.role)) {
            throw new Error('Invalid role');
        }

        if (['viewer', 'commenter'].includes(claims.role)) {
            data.connectionConfig.readOnly = true;
        }

        return {
            userId: claims.sub,
            role: claims.role
        };
    },

    async onLoadDocument({ documentName, document }) {

        await loadDocument(documentName, document);
    },

    async onChange({ documentName, update }) {

        await saveUpdate(documentName, update);

        console.log('Saved update:', documentName);
    },

    async onStoreDocument({ documentName }) {

        await compactDocument(documentName);
    }
});

await server.listen();

const api = express();

api.use(express.json({ limit: '1mb' }));

// Only our trusted backend may access these routes.
api.use('/internal', (req, res, next) => {

    if (req.headers['x-internal-secret'] !== internalSecret) {
        return res.status(401).json({
            error: 'Unauthorized'
        });
    }

    next();
});

// Execute operations against the actual shared Y.Doc.
async function withDocument(boardId, action) {

    const connection =
        await server.hocuspocus.openDirectConnection(boardId);

    let result;

    try {

        await connection.transact(document => {

            const objects = document.getMap('objects');

            document.transact(() => { result = action(objects); });
        
        });

        return result;

    } finally {

        await connection.disconnect();
    }
}

const allowedTypes = [
    'sticky', 'rect', 'ellipse',
    'text', 'connector', 'frame'
];

function validChanges(body) {

    if (!body || typeof body !== 'object' ||
        Array.isArray(body)) return false;

    for (const key of ['x', 'y', 'w', 'h']) {

        if (key in body && !Number.isFinite(body[key])) {
            return false;
        }
    }

    if ('w' in body && body.w <= 0) return false;
    if ('h' in body && body.h <= 0) return false;

    if ('text' in body &&
        typeof body.text !== 'string') return false;

    if ('color' in body &&
        typeof body.color !== 'string') return false;

    for (const key of ['sourceId','targetId']) {
        if (key in body && typeof body[key] !== 'string') return false;
    }
    return true;
}

// GET objects.
api.get('/internal/boards/:boardId/objects',
    async (req, res) => {

        const objects = await withDocument(
            req.params.boardId,
            map => Array.from(map.values())
                .map(obj => obj.toJSON())
        );

        res.json({ objects });
    }
);

api.get('/internal/boards/:boardId/objects/:id', async (req,res) => {
    const found = await withDocument(req.params.boardId, objects => objects.has(req.params.id));
    res.sendStatus(found ? 204 : 404);
});

// POST object.
api.post('/internal/boards/:boardId/objects',
    async (req, res) => {

        const body = req.body;

        if (!validChanges(body) ||
            !allowedTypes.includes(body.type)) {

            return res.status(400).json({
                error: 'Invalid object'
            });
        }

        const id = randomUUID();

        await withDocument(req.params.boardId, objects => {

            const obj = new Y.Map();

            obj.set('id', id);
            obj.set('type', body.type);
            obj.set('x', body.x ?? 100);
            obj.set('y', body.y ?? 100);
            obj.set('w', body.w ?? 180);
            obj.set('h', body.h ?? 130);

            obj.set('text', new Y.Text(body.text ?? ''));

            obj.set('color',
                body.color ??
                (body.type === 'sticky'
                    ? '#fef08a'
                    : '#dbeafe'));

            for (const key of ['sourceId','targetId']) {
                if (key in body) obj.set(key,body[key]);
            }
            objects.set(id, obj);
        });

        res.status(201).json({ id });
    }
);

// PATCH object.
api.patch('/internal/boards/:boardId/objects/:id',
    async (req, res) => {

        if (!validChanges(req.body)) {

            return res.status(400).json({
                error: 'Invalid changes'
            });
        }

        const result = await withDocument(
            req.params.boardId,
            objects => {

                const obj = objects.get(req.params.id);

                if (!obj) return null;

                for (const key of [
                    'x', 'y', 'w', 'h', 'color', 'sourceId', 'targetId'
                ]) {

                    if (key in req.body) {
                        obj.set(key, req.body[key]);
                    }
                }

                if ('text' in req.body) {

                    const text = obj.get('text');

                    if (text instanceof Y.Text) {

                        text.delete(0, text.length);
                        text.insert(0, req.body.text);

                    } else {

                        obj.set(
                            'text',
                            new Y.Text(req.body.text)
                        );
                    }
                }

                return obj.toJSON();
            }
        );

        if (!result) {

            return res.status(404).json({
                error: 'Object not found'
            });
        }

        res.json(result);
    }
);

api.post(
    '/internal/boards/:boardId/versions',
    async (req, res) => {

        const { boardId } = req.params;

        const connection = await server.hocuspocus
            .openDirectConnection(boardId);

        try {

            let version;

            await connection.transact(document => {

                version = saveVersion(
                    boardId,
                    document,
                    req.body.label || 'Manual version'
                );
            });

            res.status(201).json(await version);

        } finally {

            await connection.disconnect();
        }
    }
);

api.get(
    '/internal/boards/:boardId/versions',
    async (req, res) => {

        const versions = await getVersions(
            req.params.boardId
        );

        res.json(versions);
    }
);

api.post(
    '/internal/boards/:boardId/versions/:versionId/restore',
    async (req, res) => {

        const { boardId, versionId } = req.params;

        const snapshot = await getVersion(
            boardId,
            versionId
        );

        if (!snapshot) {
            return res.status(404).json({
                error: 'Version not found'
            });
        }

        const historicalDoc = new Y.Doc();

        try {

            Y.applyUpdate(historicalDoc, snapshot);

            const historicalObjects = historicalDoc
                .getMap('objects')
                .toJSON();

            await withDocument(boardId, objects => {

                objects.clear();

                for (const [id, value] of
                    Object.entries(historicalObjects)) {

                    const object = new Y.Map();

                    for (const [key, field] of
                        Object.entries(value)) {

                        object.set(
                            key,
                            key === 'text'
                                ? new Y.Text(String(field))
                                : field
                        );
                    }

                    objects.set(id, object);
                }
            });

            res.json({ restored: true });

        } finally {

            historicalDoc.destroy();
        }
    }
);

api.use((err, req, res, next) => {

    console.error(err);

    res.status(500).json({
        error: 'Internal server error'
    });
});

api.listen(Number(process.env.INTERNAL_PORT || 1235), process.env.INTERNAL_HOST || '127.0.0.1', () => {
    console.log('Internal API running on port 1235');
});
