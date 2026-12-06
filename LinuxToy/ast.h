#ifndef AST_H
#define AST_H

typedef enum { TYPE_I32, TYPE_F32, TYPE_STR, TYPE_INVALID } ValueType;
typedef enum { N_NUM, N_FLOAT, N_STRING, N_VAR, N_BINOP, N_UNOP, N_DECL,
               N_ASSIGN, N_PRINT, N_PRINTSTR, N_READ, N_IF, N_WHILE } NodeType;
typedef enum { OP_ADD, OP_SUB, OP_MUL, OP_DIV, OP_MOD, OP_LT, OP_GT,
               OP_LE, OP_GE, OP_EQ, OP_NE, OP_AND, OP_OR, OP_NEG, OP_NOT } OpType;

typedef struct Node {
    NodeType type;
    int line;
    int value;
    float fvalue;
    ValueType data_type;
    OpType op;
    char *name;
    struct Node *a, *b, *c, *next;
} Node;

Node *mk_num(int value);
Node *mk_float(float value);
Node *mk_string(char *text);
Node *mk_var(char *name);
Node *mk_binop(OpType op, Node *left, Node *right);
Node *mk_unop(OpType op, Node *operand);
Node *mk_decl(ValueType type, char *name, Node *init);
Node *mk_assign(char *name, Node *expr);
Node *mk_print(Node *expr);
Node *mk_print_str(char *text);
Node *mk_read(char *name);
Node *mk_if(Node *cond, Node *then_part, Node *else_part);
Node *mk_while(Node *cond, Node *body);
Node *append_stmt(Node *list, Node *stmt);
int check_program(Node *program);
void exec_program(Node *program);
void free_tree(Node *node);

#endif
