const { z } = require("zod");

const requestPartsSchema = z.object({
  params: z.record(z.string(), z.unknown()).optional(),
  query: z.record(z.string(), z.unknown()).optional(),
  body: z.unknown().optional(),
  headers: z.record(z.string(), z.unknown()).optional(),
});

function validateRequest(schema) {
  return (request, _response, next) => {
    const parsedRequest = requestPartsSchema.safeParse({
      params: request.params,
      query: request.query,
      body: request.body,
      headers: request.headers,
    });

    if (!parsedRequest.success) {
      return next(parsedRequest.error);
    }

    const result = schema.safeParse(parsedRequest.data);

    if (!result.success) {
      return next(result.error);
    }

    request.validated = result.data;
    return next();
  };
}

module.exports = validateRequest;
