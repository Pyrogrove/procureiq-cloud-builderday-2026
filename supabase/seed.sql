insert into public.suppliers_seed(code,name,scenario,net_comparable_cost_sgd,recommended) values
('A-initial','Meridian Business Systems Pte Ltd','initial',60500.00,true),
('B-initial','Kestrel Tech Distribution Pte Ltd','initial',61050.00,false),
('C-initial','Northgate IT Solutions Pte Ltd','initial',59403.67,false),
('A-A','Meridian Business Systems Pte Ltd','A',60500.00,false),
('B-A','Kestrel Tech Distribution Pte Ltd','A',61050.00,false),
('C-A','Northgate IT Solutions Pte Ltd','A',59403.67,true),
('A-B','Meridian Business Systems Pte Ltd','B',60500.00,false),
('B-B','Kestrel Tech Distribution Pte Ltd','B',54700.00,true),
('C-B','Northgate IT Solutions Pte Ltd','B',59403.67,false)
on conflict (code) do nothing;
