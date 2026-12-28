// File: src/middlewares/validateSchema.js
// Middleware kiểm định đầu vào chuẩn Zod v4 (body / query / params)
// Giữ nguyên format lỗi { status: 'error', message } tương thích 100% Web & Mobile,
// đồng thời bổ sung code + danh sách errors chi tiết theo từng trường.

function formatZodIssues(issues = []) {
  return issues.map((issue) => ({
    field: Array.isArray(issue.path) && issue.path.length ? issue.path.join('.') : '_root',
    message: issue.message || 'Giá trị không hợp lệ',
  }));
}

function makeValidator(source, schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source] ?? {});
    if (!parsed.success) {
      const errors = formatZodIssues(parsed.error?.issues);
      return res.status(400).json({
        status: 'error',
        code: 'VALIDATION_ERROR',
        message: errors[0]?.message || 'Dữ liệu đầu vào không hợp lệ!',
        errors,
      });
    }

    if (source === 'body') {
      req.body = parsed.data;
    } else if (source === 'query') {
      req.validatedQuery = parsed.data;
    } else if (source === 'params') {
      req.validatedParams = parsed.data;
    }

    return next();
  };
}

const validateBody = (schema) => makeValidator('body', schema);
const validateQuery = (schema) => makeValidator('query', schema);
const validateParams = (schema) => makeValidator('params', schema);

module.exports = {
  validateBody,
  validateQuery,
  validateParams,
  formatZodIssues,
};
