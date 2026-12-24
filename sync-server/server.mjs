import { Server } from '@hocuspocus/server';

const server = new Server({
    port: 1234,

    async onConnect(data) {
        console.log("User connected:", data.documentName);
    },

    async onChange(data) {
        console.log("Board changed:", data.documentName);
    }
});

server.listen();