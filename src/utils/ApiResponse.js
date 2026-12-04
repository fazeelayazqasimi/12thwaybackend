class ApiResponse {
  constructor(statusCode, data, meta = undefined, message = 'Success') {
    this.success = statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    if (meta) this.meta = meta;
  }

  static ok(res, data, meta) {
    return res.status(200).json(new ApiResponse(200, data, meta));
  }

  static created(res, data, meta) {
    return res.status(201).json(new ApiResponse(201, data, meta, 'Created'));
  }

  static noContent(res) {
    return res.status(204).send();
  }
}

function sendPaginated(res, { items, page, limit, total }) {
  return res.status(200).json(
    new ApiResponse(200, items, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    })
  );
}

module.exports = { ApiResponse, sendPaginated };
