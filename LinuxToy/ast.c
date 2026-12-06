#include "ast.h"

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

extern int yylineno;

typedef struct Symbol {
    char *name;
    ValueType type;
    int initialized;
    union { int32_t i; float f; char *s; } value;
    struct Symbol *next;
} Symbol;

typedef struct Value {
    ValueType type;
    union { int32_t i; float f; const char *s; } as;
} Value;

static Symbol *symbols;
static int runtime_error;

static void *xcalloc(size_t n, size_t size)
{
    void *p = calloc(n, size);
    if (!p) { fputs("ast.c: out of memory\n", stderr); exit(EXIT_FAILURE); }
    return p;
}

static char *copy_n(const char *s, size_t n)
{
    char *p = (char *)malloc(n + 1);
    if (!p) { fputs("ast.c: out of memory\n", stderr); exit(EXIT_FAILURE); }
    memcpy(p, s, n);
    p[n] = '\0';
    return p;
}

static char *copy_string(const char *s)
{
    return s ? copy_n(s, strlen(s)) : NULL;
}

static char *decode_string(const char *quoted)
{
    size_t i, n, out = 0;
    char *s;
    if (!quoted) return copy_string("");
    n = strlen(quoted);
    s = (char *)malloc(n + 1);
    if (!s) { fputs("ast.c: out of memory\n", stderr); exit(EXIT_FAILURE); }
    for (i = (n >= 2 && quoted[0] == '"') ? 1 : 0;
         i < n && !(i == n - 1 && quoted[n - 1] == '"'); ++i) {
        if (quoted[i] == '\\' && i + 1 < n) {
            ++i;
            switch (quoted[i]) {
            case 'n': s[out++] = '\n'; break;
            case 't': s[out++] = '\t'; break;
            case 'r': s[out++] = '\r'; break;
            default: s[out++] = quoted[i]; break;
            }
        } else s[out++] = quoted[i];
    }
    s[out] = '\0';
    return s;
}

static Node *new_node(NodeType type)
{
    Node *n = (Node *)xcalloc(1, sizeof(*n));
    n->type = type;
    n->line = yylineno;
    return n;
}

Node *mk_num(int v) { Node *n = new_node(N_NUM); n->value = v; return n; }
Node *mk_float(float v) { Node *n = new_node(N_FLOAT); n->fvalue = v; return n; }
Node *mk_string(char *s) { Node *n = new_node(N_STRING); n->name = decode_string(s); return n; }
Node *mk_var(char *s) { Node *n = new_node(N_VAR); n->name = copy_string(s); return n; }

Node *mk_binop(OpType op, Node *l, Node *r)
{
    Node *n = new_node(N_BINOP); n->op = op; n->a = l; n->b = r; return n;
}
Node *mk_unop(OpType op, Node *a)
{
    Node *n = new_node(N_UNOP); n->op = op; n->a = a; return n;
}
Node *mk_decl(ValueType t, char *name, Node *init)
{
    Node *n = new_node(N_DECL); n->data_type = t; n->name = copy_string(name); n->a = init; return n;
}
Node *mk_assign(char *name, Node *expr)
{
    Node *n = new_node(N_ASSIGN); n->name = copy_string(name); n->a = expr; return n;
}
Node *mk_print(Node *expr) { Node *n = new_node(N_PRINT); n->a = expr; return n; }
Node *mk_print_str(char *s)
{
    Node *n = new_node(N_PRINTSTR); n->name = decode_string(s); return n;
}
Node *mk_read(char *name) { Node *n = new_node(N_READ); n->name = copy_string(name); return n; }
Node *mk_if(Node *cond, Node *yes, Node *no)
{
    Node *n = new_node(N_IF); n->a = cond; n->b = yes; n->c = no; return n;
}
Node *mk_while(Node *cond, Node *body)
{
    Node *n = new_node(N_WHILE); n->a = cond; n->b = body; return n;
}

Node *append_stmt(Node *list, Node *stmt)
{
    Node *p;
    if (!stmt) return list;
    if (!list) return stmt;
    for (p = list; p->next; p = p->next) { }
    p->next = stmt;
    return list;
}

static Symbol *find_symbol(const char *name)
{
    Symbol *s;
    for (s = symbols; s; s = s->next) {
        if (strcmp(s->name, name) == 0) return s;
    }
    return NULL;
}

static Symbol *add_symbol(const char *name, ValueType type)
{
    Symbol *s = (Symbol *)xcalloc(1, sizeof(*s));
    s->name = copy_string(name);
    s->type = type;
    s->next = symbols;
    symbols = s;
    return s;
}

static void clear_symbols(void)
{
    while (symbols) {
        Symbol *next = symbols->next;
        free(symbols->name);
        if (symbols->type == TYPE_STR) free(symbols->value.s);
        free(symbols);
        symbols = next;
    }
}

static int sem_error(const Node *n, const char *message, const char *name)
{
    fprintf(stderr, "line %d: %s%s%s\n", n ? n->line : 0, message,
            name ? " '" : "", name ? name : "");
    if (name) fputs("'\n", stderr);
    return 1;
}

static int numeric(ValueType t) { return t == TYPE_I32 || t == TYPE_F32; }
static int assignable(ValueType target, ValueType source)
{
    return target == source || (target == TYPE_F32 && source == TYPE_I32);
}

static ValueType check_expr(const Node *n, int *errors);
static void check_list(const Node *n, int *errors);

static ValueType check_expr(const Node *n, int *errors)
{
    ValueType a, b;
    Symbol *s;
    if (!n) return TYPE_INVALID;
    switch (n->type) {
    case N_NUM: return TYPE_I32;
    case N_FLOAT: return TYPE_F32;
    case N_STRING: return TYPE_STR;
    case N_VAR:
        s = find_symbol(n->name);
        if (!s) { *errors += sem_error(n, "undeclared variable:", n->name); return TYPE_INVALID; }
        return s->type;
    case N_UNOP:
        a = check_expr(n->a, errors);
        if (n->op == OP_NOT) {
            if (!numeric(a) && a != TYPE_INVALID) *errors += sem_error(n, "operator ! requires a number", NULL);
            return TYPE_I32;
        }
        if (!numeric(a) && a != TYPE_INVALID) *errors += sem_error(n, "unary minus requires a number", NULL);
        return a;
    case N_BINOP:
        a = check_expr(n->a, errors); b = check_expr(n->b, errors);
        if (a == TYPE_INVALID || b == TYPE_INVALID) return TYPE_INVALID;
        if (n->op == OP_ADD || n->op == OP_SUB || n->op == OP_MUL || n->op == OP_DIV) {
            if (!numeric(a) || !numeric(b)) { *errors += sem_error(n, "arithmetic operators require numbers", NULL); return TYPE_INVALID; }
            return a == TYPE_F32 || b == TYPE_F32 ? TYPE_F32 : TYPE_I32;
        }
        if (n->op == OP_MOD) {
            if (a != TYPE_I32 || b != TYPE_I32) { *errors += sem_error(n, "operator % only works with i32 values", NULL); return TYPE_INVALID; }
            return TYPE_I32;
        }
        if (n->op == OP_AND || n->op == OP_OR) {
            if (!numeric(a) || !numeric(b)) *errors += sem_error(n, "logical operators require numbers", NULL);
            return TYPE_I32;
        }
        if (n->op == OP_EQ || n->op == OP_NE) {
            if (!((numeric(a) && numeric(b)) || a == b)) *errors += sem_error(n, "these types cannot be compared", NULL);
            return TYPE_I32;
        }
        if (n->op == OP_LT || n->op == OP_GT || n->op == OP_LE || n->op == OP_GE) {
            if (!numeric(a) || !numeric(b)) *errors += sem_error(n, "ordered comparisons require numbers", NULL);
            return TYPE_I32;
        }
        return TYPE_INVALID;
    default: return TYPE_INVALID;
    }
}

static void check_list(const Node *n, int *errors)
{
    for (; n; n = n->next) {
        Symbol *s;
        ValueType t;
        switch (n->type) {
        case N_DECL:
            if (find_symbol(n->name)) { *errors += sem_error(n, "variable declared more than once:", n->name); break; }
            s = add_symbol(n->name, n->data_type);
            if (n->a) {
                t = check_expr(n->a, errors);
                if (!assignable(s->type, t)) *errors += sem_error(n, "initializer has the wrong type for:", n->name);
                s->initialized = 1;
            }
            break;
        case N_ASSIGN:
            t = check_expr(n->a, errors); s = find_symbol(n->name);
            if (!s) *errors += sem_error(n, "undeclared variable:", n->name);
            else if (!assignable(s->type, t)) *errors += sem_error(n, "assignment has the wrong type for:", n->name);
            else s->initialized = 1;
            break;
        case N_PRINT: (void)check_expr(n->a, errors); break;
        case N_PRINTSTR: break;
        case N_READ:
            s = find_symbol(n->name);
            if (!s) *errors += sem_error(n, "undeclared variable:", n->name);
            else s->initialized = 1;
            break;
        case N_IF:
            t = check_expr(n->a, errors);
            if (!numeric(t) && t != TYPE_INVALID) *errors += sem_error(n, "if condition must be numeric", NULL);
            check_list(n->b, errors); check_list(n->c, errors); break;
        case N_WHILE:
            t = check_expr(n->a, errors);
            if (!numeric(t) && t != TYPE_INVALID) *errors += sem_error(n, "while condition must be numeric", NULL);
            check_list(n->b, errors); break;
        default: *errors += sem_error(n, "unknown statement", NULL); break;
        }
    }
}

int check_program(Node *program)
{
    int errors = 0;
    clear_symbols();
    check_list(program, &errors);
    clear_symbols();
    return errors;
}

static Value eval(const Node *n);
static void exec_list(Node *n);

static Value invalid_value(void) { Value v; v.type = TYPE_INVALID; v.as.i = 0; return v; }
static float as_float(Value v) { return v.type == TYPE_F32 ? v.as.f : (float)v.as.i; }

static Value eval(const Node *n)
{
    Value x, y, out;
    Symbol *s;
    int32_t a, b;
    float af, bf;
    out = invalid_value();
    if (!n || runtime_error) return out;
    switch (n->type) {
    case N_NUM: out.type = TYPE_I32; out.as.i = (int32_t)n->value; return out;
    case N_FLOAT: out.type = TYPE_F32; out.as.f = n->fvalue; return out;
    case N_STRING: out.type = TYPE_STR; out.as.s = n->name; return out;
    case N_VAR:
        s = find_symbol(n->name);
        if (!s || !s->initialized) { fprintf(stderr, "line %d: variable used before initialization: %s\n", n->line, n->name); runtime_error = 1; return out; }
        out.type = s->type;
        if (s->type == TYPE_I32) out.as.i = s->value.i;
        else if (s->type == TYPE_F32) out.as.f = s->value.f;
        else out.as.s = s->value.s;
        return out;
    case N_UNOP:
        x = eval(n->a); if (runtime_error) return out;
        if (n->op == OP_NOT) { out.type = TYPE_I32; out.as.i = numeric(x.type) ? !(x.type == TYPE_F32 ? x.as.f != 0.0f : x.as.i != 0) : 0; return out; }
        if (x.type == TYPE_F32) { out.type = TYPE_F32; out.as.f = -x.as.f; return out; }
        out.type = TYPE_I32; out.as.i = (int32_t)(0u - (uint32_t)x.as.i); return out;
    case N_BINOP:
        x = eval(n->a); if (runtime_error) return out;
        if (n->op == OP_AND && numeric(x.type) && as_float(x) == 0.0f) { out.type = TYPE_I32; out.as.i = 0; return out; }
        if (n->op == OP_OR && numeric(x.type) && as_float(x) != 0.0f) { out.type = TYPE_I32; out.as.i = 1; return out; }
        y = eval(n->b); if (runtime_error) return out;
        if ((n->op == OP_EQ || n->op == OP_NE) && x.type == TYPE_STR && y.type == TYPE_STR) {
            int same = strcmp(x.as.s ? x.as.s : "", y.as.s ? y.as.s : "") == 0;
            out.type = TYPE_I32; out.as.i = n->op == OP_EQ ? same : !same; return out;
        }
        if (n->op == OP_MOD) {
            a = x.as.i; b = y.as.i;
            if (!b) { fprintf(stderr, "line %d: modulo by zero\n", n->line); runtime_error = 1; return out; }
            out.type = TYPE_I32; out.as.i = (a == INT32_MIN && b == -1) ? 0 : a % b; return out;
        }
        if (n->op == OP_AND || n->op == OP_OR || n->op == OP_EQ || n->op == OP_NE ||
            n->op == OP_LT || n->op == OP_GT || n->op == OP_LE || n->op == OP_GE) {
            int result;
            if (x.type == TYPE_I32 && y.type == TYPE_I32) {
                a = x.as.i; b = y.as.i;
                switch (n->op) {
                case OP_AND: result = a != 0 && b != 0; break;
                case OP_OR: result = a != 0 || b != 0; break;
                case OP_EQ: result = a == b; break; case OP_NE: result = a != b; break;
                case OP_LT: result = a < b; break; case OP_GT: result = a > b; break;
                case OP_LE: result = a <= b; break; default: result = a >= b; break;
                }
                out.type = TYPE_I32; out.as.i = result; return out;
            }
            af = as_float(x); bf = as_float(y);
            switch (n->op) {
            case OP_AND: result = af != 0.0f && bf != 0.0f; break;
            case OP_OR: result = af != 0.0f || bf != 0.0f; break;
            case OP_EQ: result = af == bf; break; case OP_NE: result = af != bf; break;
            case OP_LT: result = af < bf; break; case OP_GT: result = af > bf; break;
            case OP_LE: result = af <= bf; break; default: result = af >= bf; break;
            }
            out.type = TYPE_I32; out.as.i = result; return out;
        }
        if (x.type == TYPE_F32 || y.type == TYPE_F32) {
            af = as_float(x); bf = as_float(y); out.type = TYPE_F32;
            if (n->op == OP_DIV && bf == 0.0f) { fprintf(stderr, "line %d: division by zero\n", n->line); runtime_error = 1; return invalid_value(); }
            if (n->op == OP_ADD) out.as.f = af + bf;
            else if (n->op == OP_SUB) out.as.f = af - bf;
            else if (n->op == OP_MUL) out.as.f = af * bf;
            else out.as.f = af / bf;
            return out;
        }
        a = x.as.i; b = y.as.i; out.type = TYPE_I32;
        if (n->op == OP_ADD) out.as.i = (int32_t)((uint32_t)a + (uint32_t)b);
        else if (n->op == OP_SUB) out.as.i = (int32_t)((uint32_t)a - (uint32_t)b);
        else if (n->op == OP_MUL) out.as.i = (int32_t)((uint32_t)a * (uint32_t)b);
        else if (n->op == OP_DIV) {
            if (!b) { fprintf(stderr, "line %d: division by zero\n", n->line); runtime_error = 1; return invalid_value(); }
            out.as.i = (a == INT32_MIN && b == -1) ? INT32_MIN : a / b;
        }
        return out;
    default: return out;
    }
}

static int truthy(Value v)
{
    return v.type == TYPE_F32 ? v.as.f != 0.0f : (v.type == TYPE_I32 && v.as.i != 0);
}

static void store(Symbol *s, Value v)
{
    if (s->type == TYPE_STR) {
        char *fresh = copy_string(v.as.s ? v.as.s : "");
        free(s->value.s); s->value.s = fresh;
    } else if (s->type == TYPE_F32) s->value.f = as_float(v);
    else s->value.i = v.type == TYPE_F32 ? (int32_t)v.as.f : v.as.i;
    s->initialized = 1;
}

static void exec_list(Node *n)
{
    for (; n && !runtime_error; n = n->next) {
        Symbol *s; Value v;
        switch (n->type) {
        case N_DECL:
            s = find_symbol(n->name);
            if (!s) s = add_symbol(n->name, n->data_type);
            s->initialized = 0;
            if (n->a) { v = eval(n->a); if (!runtime_error) store(s, v); }
            break;
        case N_ASSIGN:
            s = find_symbol(n->name); v = eval(n->a);
            if (!runtime_error && s) store(s, v);
            break;
        case N_PRINT:
            v = eval(n->a);
            if (runtime_error) break;
            if (v.type == TYPE_I32) printf("%d\n", (int)v.as.i);
            else if (v.type == TYPE_F32) printf("%.7g\n", (double)v.as.f);
            else if (v.type == TYPE_STR) printf("%s\n", v.as.s ? v.as.s : "");
            break;
        case N_PRINTSTR: fputs(n->name ? n->name : "", stdout); break;
        case N_READ:
            s = find_symbol(n->name);
            if (!s) break;
            if (s->type == TYPE_I32) { int value; if (scanf("%d", &value) != 1) runtime_error = 1; else { v.type = TYPE_I32; v.as.i = value; store(s, v); } }
            else if (s->type == TYPE_F32) { float value; if (scanf("%f", &value) != 1) runtime_error = 1; else { v.type = TYPE_F32; v.as.f = value; store(s, v); } }
            else { char buffer[4096]; if (scanf("%4095s", buffer) != 1) runtime_error = 1; else { v.type = TYPE_STR; v.as.s = buffer; store(s, v); } }
            if (runtime_error) fprintf(stderr, "line %d: invalid input for read\n", n->line);
            break;
        case N_IF: v = eval(n->a); if (!runtime_error) exec_list(truthy(v) ? n->b : n->c); break;
        case N_WHILE:
            while (!runtime_error) { v = eval(n->a); if (runtime_error || !truthy(v)) break; exec_list(n->b); }
            break;
        default: runtime_error = 1; break;
        }
    }
}

void exec_program(Node *program)
{
    clear_symbols(); runtime_error = 0; exec_list(program); clear_symbols();
}

void free_tree(Node *node)
{
    while (node) {
        Node *next = node->next;
        free_tree(node->a); free_tree(node->b); free_tree(node->c);
        free(node->name); free(node); node = next;
    }
}
