import { createServer } from "node:http";

const port = Number(process.env.MOCK_PORT ?? 4010);

const completion = {
  choices: [
    {
      message: {
        content: JSON.stringify({
          summary: "A reminder about where to plant the tomatoes this spring.",
          tags: ["Garden", "Tomatoes", "spring planning"],
          title: "Tomato planting plan",
        }),
      },
    },
  ],
};

const server = createServer((request, response) => {
  request.resume();
  request.on("end", () => {
    response.setHeader("content-type", "application/json");

    if (request.url?.endsWith("/audio/transcriptions") === true) {
      response.end(
        JSON.stringify({
          language: "en",
          text: "Remember to plant the tomatoes along the south fence before the first week of May.",
        })
      );
    } else if (request.url?.endsWith("/chat/completions") === true) {
      response.end(JSON.stringify(completion));
    } else {
      response.statusCode = 404;
      response.end("{}");
    }
  });
});

server.listen(port, "127.0.0.1");
